import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Bar,
  CartesianGrid,
  Legend,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { financialDataQuery } from "@/lib/financial-queries";
import { analyzeFinancials, monthlyEvolution } from "@/lib/financial-analysis";
import { brl, dt, qty } from "@/lib/format";
import { Panel } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TablePagination, usePagination } from "@/components/app/TablePagination";
import { cn } from "@/lib/utils";

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
function monthRange(year: number, month: number) {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from, to: `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}` };
}
const monthLabel = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

type SortKey = "revenue" | "grossProfit" | "quantity" | "margin";

export function FinancialAnalysis({ companyId }: { companyId: string }) {
  const data = useQuery(financialDataQuery(companyId));
  const now = new Date();
  const [mode, setMode] = useState<"month" | "year" | "custom">("month");
  const [month, setMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
  );
  const [year, setYear] = useState(String(now.getFullYear()));
  const [customFrom, setCustomFrom] = useState(isoDay(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [customTo, setCustomTo] = useState(isoDay(now));
  const [sort, setSort] = useState<SortKey>("revenue");
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);

  const range = useMemo(() => {
    if (mode === "year") return { from: `${year}-01-01`, to: `${year}-12-31` };
    if (mode === "custom") return { from: customFrom, to: customTo };
    const [y = now.getFullYear(), m = 1] = month.split("-").map(Number);
    return monthRange(y, m);
  }, [mode, month, year, customFrom, customTo]);

  const previousRange = useMemo(() => {
    const fromDate = new Date(range.from + "T12:00:00Z");
    const toDate = new Date(range.to + "T12:00:00Z");
    const days = Math.round((toDate.getTime() - fromDate.getTime()) / 86400000) + 1;
    const prevTo = new Date(fromDate.getTime() - 86400000);
    const prevFrom = new Date(prevTo.getTime() - (days - 1) * 86400000);
    return { from: isoDay(prevFrom), to: isoDay(prevTo) };
  }, [range]);

  const today = isoDay(now);
  const summary = data.data
    ? analyzeFinancials({ ...data.data, ...range, today })
    : null;
  const previous = data.data
    ? analyzeFinancials({ ...data.data, ...previousRange, today })
    : null;
  const evolution = data.data ? monthlyEvolution({ ...data.data, today }, 12, today) : [];

  const products = useMemo(() => {
    const rows = [...(summary?.products ?? [])];
    rows.sort((a, b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity));
    return rows;
  }, [summary, sort]);
  const pagination = usePagination(products, 25);

  const productSales = useMemo(() => {
    if (!selectedProduct || !data.data) return [];
    const saleById = new Map(data.data.sales.map((s) => [s.id, s]));
    return data.data.items
      .filter((item) => item.product_id === selectedProduct)
      .map((item) => ({ item, sale: saleById.get(item.sale_id) }))
      .filter(
        ({ sale }) =>
          sale &&
          sale.status === "finalizada" &&
          sale.created_at.slice(0, 10) >= range.from &&
          sale.created_at.slice(0, 10) <= range.to,
      )
      .sort((a, b) => (b.sale!.created_at > a.sale!.created_at ? 1 : -1));
  }, [selectedProduct, data.data, range]);

  if (data.isLoading) return <p className="text-muted-foreground">Carregando análise financeira…</p>;
  if (data.isError || !summary)
    return <p className="text-destructive">Não foi possível carregar os dados financeiros. Atualize a página.</p>;

  const delta = (current: number, prev: number | undefined) =>
    prev == null || prev === 0 ? null : ((current - prev) / Math.abs(prev)) * 100;
  const deltaText = (value: number | null) =>
    value == null ? "sem base no período anterior" : `${value >= 0 ? "+" : ""}${value.toFixed(1).replace(".", ",")}% vs. período anterior`;

  const cards = [
    { label: "Faturamento (competência)", value: brl(summary.revenue), hint: `${summary.salesCount} vendas · ${deltaText(delta(summary.revenue, previous?.revenue))}` },
    { label: "Lucro bruto", value: brl(summary.grossProfit), hint: summary.grossMargin != null ? `${summary.grossMargin.toFixed(1).replace(".", ",")}% do faturamento` : "—" },
    { label: "Despesas operacionais", value: brl(summary.fixedExpenses + summary.recognizedLosses), hint: `fixas ${brl(summary.fixedExpenses)}${summary.recognizedLosses ? ` · perdas ${brl(summary.recognizedLosses)}` : ""}` },
    {
      label: summary.netProfit >= 0 ? "Lucro líquido" : "Prejuízo do período",
      value: brl(Math.abs(summary.netProfit)),
      hint: deltaText(delta(summary.netProfit, previous?.netProfit)),
      tone: summary.netProfit >= 0 ? "text-success" : "text-destructive",
    },
    { label: "Total recebido (caixa)", value: brl(summary.totalReceived), hint: `na venda ${brl(summary.receivedAtSale)} · fiado recebido ${brl(summary.receivedLater)}` },
    { label: "Contas a receber", value: brl(summary.receivableTotal), hint: `${summary.receivableCount} em aberto · vencido ${brl(summary.receivableOverdue)}`, tone: summary.receivableOverdue > 0 ? "text-destructive" : undefined },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex gap-1.5" role="group" aria-label="Tipo de período">
          {(
            [
              ["month", "Mês"],
              ["year", "Ano"],
              ["custom", "Personalizado"],
            ] as const
          ).map(([value, label]) => (
            <Button key={value} type="button" size="sm" variant={mode === value ? "default" : "outline"} onClick={() => setMode(value)}>
              {label}
            </Button>
          ))}
        </div>
        {mode === "month" && (
          <div className="space-y-1.5">
            <Label htmlFor="fin-month">Mês</Label>
            <Input id="fin-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />
          </div>
        )}
        {mode === "year" && (
          <div className="space-y-1.5">
            <Label htmlFor="fin-year">Ano</Label>
            <Input id="fin-year" type="number" min="2020" max="2100" value={year} onChange={(e) => setYear(e.target.value)} className="w-28" />
          </div>
        )}
        {mode === "custom" && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="fin-from">De</Label>
              <Input id="fin-from" type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="w-44" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fin-to">Até</Label>
              <Input id="fin-to" type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="w-44" />
            </div>
          </>
        )}
        <p className="text-sm text-muted-foreground">
          Resultado por competência (mês da venda) e caixa (mês do recebimento), sem duplicar venda a prazo recebida depois.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <Panel key={card.label}>
            <p className="text-sm text-muted-foreground">{card.label}</p>
            <p className={cn("tabular mt-2 text-3xl font-semibold", card.tone)}>{card.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
          </Panel>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Panel className="lg:col-span-2">
          <h2 className="mb-4 font-semibold">Demonstrativo do período</h2>
          <dl className="space-y-2.5 text-sm">
            {[
              ["Faturamento", summary.revenue],
              ["Custo dos produtos vendidos", -summary.itemsCost],
              ["Lucro bruto", summary.grossProfit],
              ["Despesas fixas", -summary.fixedExpenses],
              ["Perdas por inadimplência reconhecidas", -summary.recognizedLosses],
              [summary.netProfit >= 0 ? "Lucro líquido" : "Prejuízo", summary.netProfit],
            ].map(([label, value], index, rows) => (
              <div
                key={label as string}
                className={cn(
                  "flex justify-between gap-3",
                  (index === 2 || index === rows.length - 1) && "border-t pt-2.5 font-semibold",
                )}
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className={cn("tabular", (value as number) < 0 && "text-destructive")}>
                  {brl(value as number)}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 border-t pt-4 text-sm">
            <p className="font-medium">Caixa e recebíveis</p>
            <dl className="mt-2.5 space-y-2.5">
              {[
                ["Recebido no período", summary.totalReceived],
                ["A receber dentro do prazo", summary.receivablePending],
                ["A receber vencido", summary.receivableOverdue],
              ].map(([label, value]) => (
                <div key={label as string} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="tabular">{brl(value as number)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              Recebível pendente ou vencido não é prejuízo: só vira perda quando baixado como
              incobrável no <Link to="/fiado" search={{ page: 0 }} className="text-primary">Fiado</Link>. Contribuição
              dos produtos aos custos fixos no período: {brl(summary.contributionTotal)} (análise
              gerencial, não descontada de novo do lucro líquido).
              {summary.itemsWithoutCost > 0 &&
                ` ${summary.itemsWithoutCost} item(ns) vendido(s) sem custo cadastrado entraram com custo zero.`}
            </p>
          </div>
        </Panel>

        <Panel className="lg:col-span-3">
          <h2 className="mb-4 font-semibold">Evolução — últimos 12 meses</h2>
          <div className="h-72">
            <ResponsiveContainer>
              <ComposedChart
                data={evolution.map((row) => ({
                  ...row,
                  label: new Date(row.month + "T12:00:00").toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }),
                }))}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v: number) => `R$${v}`} />
                <Tooltip formatter={(v: number) => brl(v)} />
                <Legend />
                <Bar dataKey="revenue" name="Faturamento" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Despesas + perdas" fill="var(--chart-4)" radius={[4, 4, 0, 0]} />
                <Line dataKey="grossProfit" name="Lucro bruto" stroke="var(--chart-2)" strokeWidth={2} />
                <Line dataKey="netProfit" name="Lucro líquido" stroke="var(--chart-3)" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Rentabilidade por produto no período</h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ordenar produtos">
            {(
              [
                ["revenue", "Maior faturamento"],
                ["grossProfit", "Maior lucro"],
                ["quantity", "Maior quantidade"],
                ["margin", "Melhor margem"],
              ] as const
            ).map(([value, label]) => (
              <Button key={value} type="button" size="sm" variant={sort === value ? "default" : "outline"} onClick={() => setSort(value)}>
                {label}
              </Button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Produto</th>
                <th className="py-2 pr-3 text-right font-medium">Qtd. vendida</th>
                <th className="py-2 pr-3 text-right font-medium">Faturamento</th>
                <th className="py-2 pr-3 text-right font-medium">Custo total</th>
                <th className="py-2 pr-3 text-right font-medium">Lucro bruto</th>
                <th className="py-2 pr-3 text-right font-medium">Contribuição custos fixos</th>
                <th className="py-2 pr-3 text-right font-medium">Após contribuição</th>
                <th className="py-2 pr-3 text-right font-medium">Margem</th>
                <th className="py-2 text-right font-medium">Vendas pendentes</th>
              </tr>
            </thead>
            <tbody>
              {pagination.pageItems.map((row) => (
                <tr key={row.productId} className="border-b">
                  <td className="py-2.5 pr-3">
                    <button
                      type="button"
                      className="text-left font-medium text-primary hover:underline"
                      onClick={() => setSelectedProduct(selectedProduct === row.productId ? null : row.productId)}
                    >
                      {row.description}
                    </button>
                    <div className="text-xs text-muted-foreground">
                      custo fixo {row.sharePercent.toFixed(1).replace(".", ",")}%
                    </div>
                  </td>
                  <td className="tabular py-2.5 pr-3 text-right">{qty(row.quantity)}</td>
                  <td className="tabular py-2.5 pr-3 text-right">{brl(row.revenue)}</td>
                  <td className="tabular py-2.5 pr-3 text-right">{brl(row.cost)}</td>
                  <td className={cn("tabular py-2.5 pr-3 text-right", row.grossProfit < 0 && "text-destructive")}>{brl(row.grossProfit)}</td>
                  <td className="tabular py-2.5 pr-3 text-right">{brl(row.contribution)}</td>
                  <td className="tabular py-2.5 pr-3 text-right">{brl(row.resultAfter)}</td>
                  <td className="tabular py-2.5 pr-3 text-right">
                    {row.margin == null ? "—" : `${row.margin.toFixed(1).replace(".", ",")}%`}
                  </td>
                  <td className="tabular py-2.5 text-right">{row.pendingSales || "—"}</td>
                </tr>
              ))}
              {!products.length && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-muted-foreground">
                    Nenhuma venda finalizada neste período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-4">
          <TablePagination
            page={pagination.page}
            pageSize={pagination.pageSize}
            pageCount={pagination.pageCount}
            total={pagination.total}
            onPage={pagination.setPage}
            onPageSize={pagination.setPageSize}
            itemLabel="produtos"
          />
        </div>
        {selectedProduct && (
          <div className="mt-5 border-t pt-4">
            <h3 className="font-medium">
              Vendas de {products.find((p) => p.productId === selectedProduct)?.description} no período
            </h3>
            <ul className="mt-3 divide-y text-sm">
              {productSales.map(({ item, sale }) => (
                <li key={sale!.id + item.product_id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    {dt(sale!.created_at)} · venda #{sale!.id.slice(0, 8).toUpperCase()}
                  </span>
                  <span className="tabular text-muted-foreground">
                    {qty(item.quantity)} un. · {brl(item.total)} · total da venda {brl(sale!.total)}
                  </span>
                </li>
              ))}
              {!productSales.length && <li className="py-2 text-muted-foreground">Sem vendas no período.</li>}
            </ul>
          </div>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          Custo de aquisição atual de cada produto (o item da venda ainda não grava o custo da
          época). Período exibido: {monthLabel(range.from)} ({range.from} a {range.to}).
        </p>
      </Panel>
    </div>
  );
}
