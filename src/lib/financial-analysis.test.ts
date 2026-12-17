import { expect, it } from "vitest";
import { analyzeFinancials, monthlyEvolution, type FinancialInput } from "./financial-analysis";

// Venda de agosto R$ 500 (custo 300, lucro 200) no fiado, recebida em outubro.
const base: FinancialInput = {
  sales: [{ id: "s1", created_at: "2026-08-10T12:00:00Z", status: "finalizada", total: 500 }],
  items: [
    { sale_id: "s1", product_id: "p1", description: "Produto", quantity: 10, total: 500 },
  ],
  payments: [{ sale_id: "s1", method: "fiado", amount: 500 }],
  receivables: [
    {
      id: "r1",
      sale_id: "s1",
      principal: 500,
      paid_total: 0,
      due_date: "2026-09-10",
      status: "aberto",
      created_at: "2026-08-10T12:00:00Z",
    },
  ],
  receipts: [{ debt_id: "r1", received_at: "2026-10-05T12:00:00Z", total: 500 }],
  costs: new Map([["p1", 30]]),
  manualShares: new Map(),
  losses: new Map(),
  monthlyFixedExpenses: 100,
  from: "2026-08-01",
  to: "2026-08-31",
  today: "2026-08-31",
};

it("competência: faturamento e lucro ficam no mês da venda", () => {
  const august = analyzeFinancials(base);
  expect(august.revenue).toBe(500);
  expect(august.itemsCost).toBe(300);
  expect(august.grossProfit).toBe(200);
  expect(august.totalReceived).toBe(0);
  expect(august.receivablePending).toBe(500);
  expect(august.netProfit).toBe(100); // 200 - 100 de despesas fixas
});

it("caixa: recebimento posterior não duplica faturamento nem lucro", () => {
  const october = analyzeFinancials({ ...base, from: "2026-10-01", to: "2026-10-31", today: "2026-10-31" });
  expect(october.revenue).toBe(0);
  expect(october.grossProfit).toBe(0);
  expect(october.receivedLater).toBe(500);
  expect(october.totalReceived).toBe(500);
});

it("vencido é exposição ao risco, não prejuízo; perda só na baixa", () => {
  const september = analyzeFinancials({ ...base, from: "2026-09-01", to: "2026-09-30", today: "2026-09-30" });
  expect(september.receivableOverdue).toBe(500);
  expect(september.recognizedLosses).toBe(0);
  const withLoss = analyzeFinancials({
    ...base,
    from: "2026-09-01",
    to: "2026-09-30",
    today: "2026-09-30",
    losses: new Map([["r1", { amount: 500, date: "2026-09-20" }]]),
  });
  expect(withLoss.recognizedLosses).toBe(500);
  expect(withLoss.receivableTotal).toBe(0);
  expect(withLoss.netProfit).toBe(-600); // -100 despesas - 500 perda
  expect(withLoss.loss).toBe(600);
});

it("venda cancelada não entra em nada", () => {
  const cancelled = analyzeFinancials({
    ...base,
    sales: base.sales.map((sale) => ({ ...sale, status: "cancelada" })),
  });
  expect(cancelled.revenue).toBe(0);
  expect(cancelled.grossProfit).toBe(0);
  expect(cancelled.receivableTotal).toBe(0);
});

it("contribuição do produto usa o percentual configurado sobre o lucro vendido", () => {
  const august = analyzeFinancials(base);
  expect(august.products[0]!.sharePercent).toBe(2.5); // padrão
  expect(august.products[0]!.contribution).toBe(5); // 2,5% de 200
  expect(august.products[0]!.resultAfter).toBe(195);
  const manual = analyzeFinancials({ ...base, manualShares: new Map([["p1", 50]]) });
  expect(manual.products[0]!.contribution).toBe(100);
  const excluded = analyzeFinancials({ ...base, manualShares: new Map([["p1", 0]]) });
  expect(excluded.products[0]!.contribution).toBe(0);
});

it("evolução mensal separa os meses", () => {
  const rows = monthlyEvolution(base, 3, "2026-10-31");
  expect(rows.map((r) => r.month)).toEqual(["2026-08-01", "2026-09-01", "2026-10-01"]);
  expect(rows[0]!.revenue).toBe(500);
  expect(rows[2]!.revenue).toBe(0);
});
