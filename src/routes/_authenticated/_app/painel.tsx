import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Boxes, Receipt, ShieldCheck, Wallet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { brl, dt, qty } from "@/lib/format";
import { financialDataQuery } from "@/lib/financial-queries";
import { analyzeFinancials } from "@/lib/financial-analysis";

export const Route = createFileRoute("/_authenticated/_app/painel")({
  head: () => ({ meta: [{ title: "Dashboard — MutPDV" }, { name: "description", content: "Visão geral da operação." }, { property: "og:title", content: "Dashboard — MutPDV" }, { property: "og:description", content: "Visão geral da operação." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Painel,
});

type Summary = { products: number; low_stock: number; pending_auth: number; open_sessions: number; finance: boolean;
  sales_today?: number; tickets_today?: number; sales_7d?: { day: string; total: number }[]; stock_value?: number | null };

function Painel() {
  const ctx = useCompany();
  const summary = useQuery({
    queryKey: ["dashboard", ctx.company_id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dashboard_summary", { p_company: ctx.company_id });
      if (error) throw error; return data as unknown as Summary;
    },
    refetchInterval: 30_000,
  });
  const low = useQuery({
    queryKey: ["low_stock", ctx.company_id],
    queryFn: async () => {
      const { data } = await supabase.from("stock_levels").select("quantity, products!inner(description, min_stock, active), stores(name)")
        .eq("company_id", ctx.company_id).limit(500);
      return (data ?? []).filter((r) => r.products.active && r.products.min_stock > 0 && Number(r.quantity) <= Number(r.products.min_stock)).slice(0, 8);
    },
  });
  const moves = useQuery({
    queryKey: ["recent_moves", ctx.company_id],
    queryFn: async () => {
      const { data } = await supabase.from("stock_movements").select("id, type, quantity, created_at, products(description)")
        .eq("company_id", ctx.company_id).order("created_at", { ascending: false }).limit(8);
      return data ?? [];
    },
  });
  const s = summary.data;
  const financial = useQuery({
    ...financialDataQuery(ctx.company_id ?? ""),
    enabled: !!ctx.company_id && !!s?.finance,
  });
  const now = new Date();
  const monthSummary = financial.data
    ? analyzeFinancials({
        ...financial.data,
        from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`,
        to: now.toISOString().slice(0, 10),
        today: now.toISOString().slice(0, 10),
      })
    : null;

  return (
    <>
      <PageHeader title={`Olá, ${ctx.employee?.name?.split(" ")[0] ?? ""}`} description={ctx.company_name} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {s?.finance ? (
          <Kpi icon={Wallet} label="Vendas hoje" value={brl(s.sales_today)} hint={`${s.tickets_today ?? 0} cupons`} />
        ) : (
          <Kpi icon={Boxes} label="Produtos ativos" value={String(s?.products ?? "—")} />
        )}
        <Kpi icon={AlertTriangle} label="Abaixo do mínimo" value={String(s?.low_stock ?? "—")} tone={s?.low_stock ? "warn" : undefined} />
        <Kpi icon={ShieldCheck} label="Autorizações pendentes" value={String(s?.pending_auth ?? "—")} tone={s?.pending_auth ? "warn" : undefined} />
        <Kpi icon={Receipt} label="Caixas abertos" value={String(s?.open_sessions ?? "—")} />
      </div>

      {s?.finance && monthSummary && (
        <Panel className="mt-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Financeiro do mês</h2>
            <Link to="/financeiro" className="text-sm text-primary">Análise completa</Link>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Faturamento", brl(monthSummary.revenue)],
              ["Lucro bruto", brl(monthSummary.grossProfit)],
              [monthSummary.netProfit >= 0 ? "Lucro líquido" : "Prejuízo", brl(Math.abs(monthSummary.netProfit))],
              ["Recebido (caixa)", brl(monthSummary.totalReceived)],
              ["Despesas", brl(monthSummary.fixedExpenses + monthSummary.recognizedLosses)],
              ["Contas a receber", brl(monthSummary.receivableTotal)],
              ["Vencido", brl(monthSummary.receivableOverdue)],
              ["Perdas reconhecidas", brl(monthSummary.recognizedLosses)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="tabular mt-1 text-xl font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {s?.finance && (
          <Panel className="lg:col-span-2">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="font-semibold">Vendas — últimos 7 dias</h2>
              {s.stock_value != null && <span className="text-sm text-muted-foreground">Estoque a custo: <b className="tabular text-foreground">{brl(s.stock_value)}</b></span>}
            </div>
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={(s.sales_7d ?? []).map((d) => ({ ...d, label: new Date(d.day + "T12:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" }) }))}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v) => `R$${v}`} />
                  <Tooltip formatter={(v: number) => brl(v)} cursor={{ fill: "var(--muted)" }} />
                  <Bar dataKey="total" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        )}
        <Panel>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Estoque baixo</h2><Link to="/estoque" className="text-sm text-primary">Ver estoque</Link></div>
          {low.data?.length ? (
            <ul className="divide-y text-sm">{low.data.map((r, i) => (
              <li key={i} className="flex justify-between py-2"><span className="truncate">{r.products.description}<span className="block text-xs text-muted-foreground">{r.stores?.name}</span></span>
                <span className="tabular text-destructive">{qty(r.quantity)} / {qty(r.products.min_stock)}</span></li>
            ))}</ul>
          ) : <p className="text-sm text-muted-foreground">Nenhum produto abaixo do mínimo.</p>}
        </Panel>
        <Panel className={s?.finance ? "lg:col-span-3" : "lg:col-span-2"}>
          <h2 className="mb-3 font-semibold">Movimentações recentes</h2>
          {moves.data?.length ? (
            <ul className="divide-y text-sm">{moves.data.map((m) => (
              <li key={m.id} className="flex justify-between gap-2 py-2"><span className="truncate">{m.products?.description}</span>
                <span className="text-muted-foreground">{m.type}</span>
                <span className={`tabular ${Number(m.quantity) < 0 ? "text-destructive" : "text-success"}`}>{Number(m.quantity) > 0 ? "+" : ""}{qty(m.quantity)}</span>
                <span className="hidden text-xs text-muted-foreground sm:block">{dt(m.created_at)}</span></li>
            ))}</ul>
          ) : <p className="text-sm text-muted-foreground">Sem movimentações ainda. Cadastre produtos e registre entradas no estoque.</p>}
        </Panel>
      </div>
    </>
  );
}

function Kpi({ icon: Icon, label, value, hint, tone }: { icon: typeof Wallet; label: string; value: string; hint?: string; tone?: "warn" | undefined }) {
  return (
    <Panel className={tone === "warn" ? "border-warning" : ""}>
      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="size-4" /> {label}</div>
      <div className="tabular mt-2 text-3xl font-semibold">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </Panel>
  );
}
