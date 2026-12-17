import { DEFAULT_FIXED_COST_SHARE_PERCENT } from "./product-profit";

/**
 * Análise financeira por competência x caixa.
 *
 * Competência: faturamento e lucro pertencem ao mês da venda, mesmo que o
 * cliente pague depois. Caixa: recebimento entra no mês em que o dinheiro
 * chegou, sem virar faturamento de novo. Venda cancelada não entra em nada;
 * recebível pendente/vencido não é prejuízo — só a baixa como perda
 * reconhecida entra no resultado, no mês da baixa.
 */
export type FinancialSale = {
  id: string;
  created_at: string;
  status: string;
  total: number;
};
export type FinancialItem = {
  sale_id: string;
  product_id: string;
  description: string;
  quantity: number;
  total: number;
};
export type FinancialPayment = { sale_id: string; method: string; amount: number };
export type FinancialReceivable = {
  id: string;
  sale_id: string;
  principal: number;
  paid_total: number | null;
  due_date: string;
  status: string;
  created_at: string;
};
export type FinancialReceipt = { debt_id: string; received_at: string; total: number };
export type CreditLoss = { amount: number; date: string };

export type FinancialInput = {
  sales: FinancialSale[];
  items: FinancialItem[];
  payments: FinancialPayment[];
  receivables: FinancialReceivable[];
  receipts: FinancialReceipt[];
  /** Custo atual de aquisição por produto (sale_items não grava o custo da época). */
  costs: Map<string, number>;
  /** Percentual manual de custo fixo por produto; ausência = padrão de 2,5%. */
  manualShares: Map<string, number>;
  /** Baixas como perda por inadimplência, por id do recebível. */
  losses: Map<string, CreditLoss>;
  /** Despesas fixas mensais cadastradas (recorrentes). */
  monthlyFixedExpenses: number;
  from: string; // yyyy-mm-dd inclusive
  to: string; // yyyy-mm-dd inclusive
  today: string; // yyyy-mm-dd
};

const day = (iso: string) => iso.slice(0, 10);
const inRange = (iso: string, from: string, to: string) => day(iso) >= from && day(iso) <= to;
const monthsBetween = (from: string, to: string) => {
  const [fy = 0, fm = 1] = from.split("-").map(Number);
  const [ty = 0, tm = 1] = to.split("-").map(Number);
  return Math.max(1, (ty - fy) * 12 + (tm - fm) + 1);
};

export function analyzeFinancials(input: FinancialInput) {
  const { from, to, today } = input;
  const validSales = input.sales.filter((s) => s.status === "finalizada");
  const periodSales = validSales.filter((s) => inRange(s.created_at, from, to));
  const periodSaleIds = new Set(periodSales.map((s) => s.id));
  const saleById = new Map(validSales.map((s) => [s.id, s]));

  const revenue = periodSales.reduce((sum, s) => sum + Number(s.total), 0);

  // Produtos vendidos no período (competência).
  type ProductRow = {
    productId: string;
    description: string;
    quantity: number;
    revenue: number;
    cost: number;
    grossProfit: number;
    sharePercent: number;
    contribution: number;
    resultAfter: number;
    margin: number | null;
    pendingSales: number;
  };
  const products = new Map<string, ProductRow>();
  const pendingSaleIds = new Set(
    input.receivables
      .filter((r) => r.status === "aberto" && !input.losses.has(r.id))
      .map((r) => r.sale_id),
  );
  let itemsCost = 0;
  let itemsWithoutCost = 0;
  for (const item of input.items) {
    if (!periodSaleIds.has(item.sale_id)) continue;
    const unitCost = input.costs.get(item.product_id);
    const cost = unitCost == null ? 0 : unitCost * Number(item.quantity);
    if (unitCost == null) itemsWithoutCost += 1;
    itemsCost += cost;
    const row =
      products.get(item.product_id) ??
      ({
        productId: item.product_id,
        description: item.description,
        quantity: 0,
        revenue: 0,
        cost: 0,
        grossProfit: 0,
        sharePercent:
          input.manualShares.get(item.product_id) ?? DEFAULT_FIXED_COST_SHARE_PERCENT,
        contribution: 0,
        resultAfter: 0,
        margin: null,
        pendingSales: 0,
      } satisfies ProductRow);
    row.quantity += Number(item.quantity);
    row.revenue += Number(item.total);
    row.cost += cost;
    if (pendingSaleIds.has(item.sale_id)) row.pendingSales += 1;
    products.set(item.product_id, row);
  }
  for (const row of products.values()) {
    row.grossProfit = row.revenue - row.cost;
    // Contribuição: percentual configurado do produto sobre o lucro bruto
    // efetivamente vendido no período (quantidade vendida × lucro unitário).
    row.contribution =
      row.grossProfit > 0 ? (row.grossProfit * row.sharePercent) / 100 : 0;
    row.resultAfter = row.grossProfit - row.contribution;
    row.margin = row.revenue > 0 ? (row.grossProfit / row.revenue) * 100 : null;
  }

  const grossProfit = revenue - itemsCost;
  const months = monthsBetween(from, to);
  const fixedExpenses = input.monthlyFixedExpenses * months;
  const contributionTotal = [...products.values()].reduce((s, p) => s + p.contribution, 0);

  // Perdas reconhecidas no período (mês da baixa, não da venda).
  const recognizedLosses = [...input.losses.values()]
    .filter((loss) => inRange(loss.date, from, to))
    .reduce((sum, loss) => sum + loss.amount, 0);

  const netProfit = grossProfit - fixedExpenses - recognizedLosses;

  // Caixa: recebido nas vendas do período (sem fiado) + recebimentos de
  // fiado cuja data de recebimento cai no período. Recebimento de venda
  // antiga entra aqui, nunca como faturamento.
  const receivedAtSale = input.payments
    .filter((p) => periodSaleIds.has(p.sale_id) && p.method !== "fiado")
    .reduce((sum, p) => sum + Number(p.amount), 0);
  const receivedLater = input.receipts
    .filter((r) => inRange(r.received_at, from, to))
    .reduce((sum, r) => sum + Number(r.total), 0);
  const totalReceived = receivedAtSale + receivedLater;

  // Contas a receber em aberto hoje (não é caixa nem prejuízo).
  let receivablePending = 0;
  let receivableOverdue = 0;
  let receivableCount = 0;
  for (const r of input.receivables) {
    if (r.status !== "aberto" || input.losses.has(r.id)) continue;
    if (!saleById.has(r.sale_id)) continue;
    const open = Math.max(0, Number(r.principal) - Number(r.paid_total ?? 0));
    if (open <= 0) continue;
    receivableCount += 1;
    if (r.due_date < today) receivableOverdue += open;
    else receivablePending += open;
  }

  return {
    revenue,
    salesCount: periodSales.length,
    itemsCost,
    itemsWithoutCost,
    grossProfit,
    grossMargin: revenue > 0 ? (grossProfit / revenue) * 100 : null,
    fixedExpenses,
    months,
    contributionTotal,
    recognizedLosses,
    netProfit,
    loss: netProfit < 0 ? -netProfit : 0,
    receivedAtSale,
    receivedLater,
    totalReceived,
    receivablePending,
    receivableOverdue,
    receivableTotal: receivablePending + receivableOverdue,
    receivableCount,
    products: [...products.values()],
  };
}

export type FinancialSummary = ReturnType<typeof analyzeFinancials>;

/** Evolução mensal (competência) para o gráfico: faturamento, lucro bruto e despesas. */
export function monthlyEvolution(
  input: Omit<FinancialInput, "from" | "to">,
  monthsBack: number,
  today: string,
) {
  const [year = 2026, month = 1] = today.split("-").map(Number);
  const rows: { month: string; revenue: number; grossProfit: number; expenses: number; netProfit: number }[] = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const date = new Date(Date.UTC(year, month - 1 - i, 1));
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + 1;
    const from = `${y}-${String(m).padStart(2, "0")}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const to = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    const summary = analyzeFinancials({ ...input, from, to, today });
    rows.push({
      month: from,
      revenue: summary.revenue,
      grossProfit: summary.grossProfit,
      expenses: summary.fixedExpenses + summary.recognizedLosses,
      netProfit: summary.netProfit,
    });
  }
  return rows;
}
