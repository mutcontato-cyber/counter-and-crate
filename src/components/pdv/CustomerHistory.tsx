import { useQuery } from "@tanstack/react-query";
import { Cake, Gift } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { brl, dt } from "@/lib/format";
import { Button } from "@/components/ui/button";

type CustomerRow = {
  id: string;
  name: string;
  created_at: string;
  details: Record<string, unknown> | null;
};

/** Histórico geral do cliente: compras, valor, lucro, fiado e aniversário. */
export function CustomerHistory({
  company,
  customer,
  onClose,
  full = false,
}: {
  company: string;
  customer: CustomerRow;
  onClose?: () => void;
  full?: boolean;
}) {
  const data = useQuery({
    queryKey: ["customer-history", company, customer.id],
    queryFn: async () => {
      const [sales, receivables, costs] = await Promise.all([
        supabase
          .from("sales")
          .select("id, total, discount, status, created_at, finalized_at, commercial_context, sale_items(product_id, quantity, unit_price, total, description)")
          .eq("company_id", company)
          .eq("status", "finalizada")
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase
          .from("credit_receivables")
          .select("*")
          .eq("company_id", company)
          .eq("customer_id", customer.id)
          .order("created_at", { ascending: false }),
        supabase.from("product_costs").select("product_id, cost").eq("company_id", company),
      ]);
      const debts = receivables.data ?? [];
      const debtSaleIds = new Set(debts.map((d) => d.sale_id));
      const mine = (sales.data ?? []).filter((s) => {
        const ctx = (s.commercial_context ?? {}) as Record<string, unknown>;
        return ctx["customer_id"] === customer.id || debtSaleIds.has(s.id);
      });
      const costMap = new Map((costs.data ?? []).map((c) => [c.product_id, Number(c.cost)]));
      let profit = 0;
      let itemsCount = 0;
      for (const sale of mine) {
        for (const item of sale.sale_items ?? []) {
          itemsCount += Number(item.quantity);
          const cost = item.product_id ? costMap.get(item.product_id) : undefined;
          if (cost != null) profit += Number(item.total) - cost * Number(item.quantity);
        }
      }
      return { sales: mine, debts, profit, itemsCount };
    },
  });
  const details = customer.details ?? {};
  const birthdate = typeof details["birthdate"] === "string" ? details["birthdate"] : "";
  const today = new Date();
  let birthdayInfo: { label: string; days: number } | null = null;
  if (birthdate) {
    const [, month, day] = birthdate.split("-").map(Number);
    if (month && day) {
      const next = new Date(today.getFullYear(), month - 1, day);
      if (next < new Date(today.getFullYear(), today.getMonth(), today.getDate()))
        next.setFullYear(today.getFullYear() + 1);
      const days = Math.round((next.getTime() - today.getTime()) / 86400000);
      birthdayInfo = {
        days,
        label: `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}`,
      };
    }
  }
  const registeredDays = Math.max(
    0,
    Math.round((today.getTime() - new Date(customer.created_at).getTime()) / 86400000),
  );
  const d = data.data;
  const totalSpent = (d?.sales ?? []).reduce((sum, s) => sum + Number(s.total), 0);
  const debts = d?.debts ?? [];
  const openDebts = debts.filter((x) => x.status === "aberto");
  const paidDebts = debts.filter((x) => x.paid_at);
  const latePaid = paidDebts.filter((x) => {
    const due = new Date(`${x.due_date}T23:59:59`);
    due.setDate(due.getDate() + Number(x.grace_days ?? 0));
    return new Date(x.paid_at!) > due;
  });
  const overdueOpen = openDebts.filter((x) => {
    const due = new Date(`${x.due_date}T23:59:59`);
    due.setDate(due.getDate() + Number(x.grace_days ?? 0));
    return due < today;
  });
  const openTotal = openDebts.reduce(
    (sum, x) => sum + Math.max(0, Number(x.principal) - Number(x.paid_total ?? 0)),
    0,
  );
  const onTimeRate = paidDebts.length
    ? Math.round(((paidDebts.length - latePaid.length) / paidDebts.length) * 100)
    : null;
  const payerLabel =
    overdueOpen.length > 0
      ? { text: "⚠️ Com fiado vencido em aberto", cls: "border-destructive/50 bg-destructive/10 text-destructive" }
      : !debts.length
        ? { text: "Sem fiado até agora", cls: "border-border bg-muted" }
        : latePaid.length === 0
          ? { text: "✅ Bom pagador — nunca atrasou", cls: "border-success/50 bg-success/10 text-success" }
          : onTimeRate != null && onTimeRate >= 80
            ? { text: `Bom pagador — ${onTimeRate}% em dia`, cls: "border-success/50 bg-success/10 text-success" }
            : { text: `Atenção — só ${onTimeRate ?? 0}% dos fiados em dia`, cls: "border-warning/60 bg-warning/15" };
  const giftWorthy =
    totalSpent >= 1000 || (d?.profit ?? 0) >= 300 || (d?.sales.length ?? 0) >= 10;
  const stat = (label: string, value: string) => (
    <div className="rounded-xl border bg-background/60 p-3 text-center">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-bold tabular">{value}</p>
    </div>
  );
  return (
    <section className="mb-6 rounded-2xl border-2 border-primary/40 bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Histórico de {customer.name}</h3>
          <p className="text-sm text-muted-foreground">
            Cliente desde {dt(customer.created_at)} ({registeredDays}{" "}
            {registeredDays === 1 ? "dia" : "dias"})
            {birthdayInfo && (
              <>
                {" "}· <Cake className="inline size-4" /> Aniversário {birthdayInfo.label}
                {birthdayInfo.days === 0
                  ? " — é hoje! 🎉"
                  : birthdayInfo.days <= 30
                    ? ` — faltam ${birthdayInfo.days} dias`
                    : ""}
              </>
            )}
          </p>
        </div>
        {onClose && (
          <Button variant="outline" size="sm" onClick={onClose}>
            Fechar
          </Button>
        )}
      </div>
      {full && (
        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          {[
            ["Telefone / WhatsApp", details["phone"]],
            ["E-mail", details["email"]],
            ["CPF", details["document"]],
            [
              "Endereço",
              [details["address"], details["number"], details["district"], details["city"], details["state"], details["zip"] ? `CEP ${details["zip"]}` : ""]
                .filter(Boolean)
                .join(" · "),
            ],
            ["Observações", details["notes"]],
          ]
            .filter(([, v]) => v)
            .map(([label, value]) => (
              <p key={String(label)} className="rounded-lg bg-muted p-3">
                <span className="text-muted-foreground">{String(label)}: </span>
                <strong>{String(value)}</strong>
              </p>
            ))}
          {!!details["phone"] && (
            <a
              className="rounded-lg bg-success/15 p-3 font-semibold text-success"
              href={`https://wa.me/55${String(details["phone"]).replace(/\D/g, "")}`}
              target="_blank"
              rel="noreferrer"
            >
              Chamar no WhatsApp
            </a>
          )}
        </div>
      )}
      {data.isPending ? (
        <p className="mt-4 text-sm text-muted-foreground">Carregando histórico…</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {stat("Compras", String(d?.sales.length ?? 0))}
            {stat("Itens comprados", String(Math.round(d?.itemsCount ?? 0)))}
            {stat("Total gasto na loja", brl(totalSpent))}
            {stat("Lucro que já deu", brl(d?.profit ?? 0))}
            {stat("Ticket médio", d?.sales.length ? brl(totalSpent / d.sales.length) : "—")}
            {stat(
              "Última compra",
              d?.sales[0] ? dt(d.sales[0].finalized_at ?? d.sales[0].created_at) : "—",
            )}
          </div>
          <div className={`mt-3 rounded-xl border p-3 text-sm font-semibold ${payerLabel.cls}`}>
            {payerLabel.text}
            {debts.length > 0 && (
              <span className="font-normal">
                {" "}· {debts.length} fiado(s), {paidDebts.length} pago(s)
                {latePaid.length > 0 ? `, ${latePaid.length} com atraso` : ""}
                {openDebts.length > 0 ? ` · em aberto ${brl(openTotal)}` : " · nada em aberto"}
              </span>
            )}
          </div>
          {giftWorthy && (
            <p className="mt-3 flex items-center gap-2 rounded-xl border border-fuchsia-300 bg-fuchsia-50 p-3 text-sm font-semibold text-fuchsia-800">
              <Gift className="size-5" /> Cliente que vale um brinde
              {birthdayInfo && birthdayInfo.days <= 30
                ? ` — aniversário chegando (${birthdayInfo.label}), boa hora para lembrar dele e presentear.`
                : " — pelo volume de compras e lucro que já trouxe."}
            </p>
          )}
          {full && debts.length > 0 && (
            <div className="mt-4">
              <h4 className="font-semibold">Fiados</h4>
              <ul className="mt-2 divide-y text-sm">
                {debts.map((x) => (
                  <li key={x.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>
                      {dt(x.created_at)} · vence {new Date(`${x.due_date}T12:00:00`).toLocaleDateString("pt-BR")}
                      {x.paid_at ? ` · pago em ${dt(x.paid_at)}` : ""}
                    </span>
                    <span className="tabular">
                      <strong>{brl(x.principal)}</strong>{" "}
                      <span className={x.status === "aberto" ? "text-warning" : "text-success"}>
                        {x.status}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(d?.sales.length ?? 0) > 0 && (
            <details className="mt-3 text-sm" open={full}>
              <summary className="cursor-pointer font-medium">
                {full ? "Todas as compras" : "Últimas compras"}
              </summary>
              <ul className="mt-2 divide-y">
                {(d?.sales ?? []).slice(0, full ? 100 : 10).map((s) => (
                  <li key={s.id} className="flex justify-between py-2">
                    <span>
                      {dt(s.finalized_at ?? s.created_at)} ·{" "}
                      {(s.sale_items ?? []).map((i) => i.description).slice(0, 3).join(", ")}
                    </span>
                    <strong className="tabular">{brl(s.total)}</strong>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Lucro calculado com o custo atual dos produtos. Compras contam as vinculadas ao
            cliente no atendimento e as vendas no fiado.
          </p>
        </>
      )}
    </section>
  );
}
