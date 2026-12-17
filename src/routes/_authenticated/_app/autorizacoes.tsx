import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { employeesQuery, productsQuery } from "@/lib/queries";
import { can } from "@/lib/roles";
import { brl, dt, errMsg, qty } from "@/lib/format";
import { AUTH_STATUS_LABELS, AUTH_TYPE_LABELS } from "@/lib/auth-labels";
import { useConfirmIdentity } from "@/components/app/ConfirmIdentity";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { TablePagination, usePagination } from "@/components/app/TablePagination";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/_app/autorizacoes")({
  head: () => ({ meta: [{ title: "Autorizações — MutPDV" }, { name: "description", content: "Central de autorizações do proprietário." }, { property: "og:title", content: "Autorizações — MutPDV" }, { property: "og:description", content: "Central de autorizações do proprietário." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Autorizacoes,
});

type Req = { id: string; type: string; status: string; payload: Record<string, unknown>; amount: number | null; reason: string;
  requested_by: string; requested_at: string; decided_by: string | null; decided_at: string | null; decision_note: string | null; used_at: string | null };

function Autorizacoes() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const isOwner = can(ctx.roles, "approve");
  const emps = useQuery(employeesQuery(ctx.company_id));
  const products = useQuery(productsQuery(ctx.company_id));
  const [tab, setTab] = useState<"pendente" | "todas">("pendente");
  const [note, setNote] = useState<Record<string, string>>({});
  const [inv, setInv] = useState<string | null>(null);
  const { confirm, dialog } = useConfirmIdentity();

  const list = useQuery({
    refetchInterval: 5000,
    queryKey: ["authorizations", ctx.company_id, tab],
    queryFn: async () => {
      let q = supabase.from("authorization_requests").select("*").eq("company_id", ctx.company_id).order("requested_at", { ascending: false }).limit(200);
      if (tab === "pendente") q = q.eq("status", "pendente");
      const { data, error } = await q; if (error) throw error; return data as unknown as Req[];
    },
  });
  const divergence = useQuery({
    queryKey: ["divergence", inv], enabled: !!inv,
    queryFn: async () => { const { data, error } = await supabase.rpc("inventory_divergence", { p_count: inv! }); if (error) throw error; return data; },
  });

  const invFlags = useQuery({
    queryKey: ["inventory_count_flags", inv], enabled: !!inv,
    queryFn: async () => { const { data, error } = await supabase.from("inventory_count_flags").select("*").eq("count_id", inv!).order("created_at"); if (error) throw error; return data; },
  });
  const invNotes = useQuery({
    queryKey: ["inventory_count_items", inv], enabled: !!inv,
    queryFn: async () => { const { data, error } = await supabase.from("inventory_count_items").select("product_id, note").eq("count_id", inv!).not("note", "is", null); if (error) throw error; return data; },
  });
  const name = (id: string | null) => emps.data?.find((e) => e.user_id === id)?.name ?? "—";
  const pagination = usePagination(list.data ?? [], 10);
  const prod = (id: unknown) => products.data?.find((p) => p.id === id);

  async function decide(r: Req, approve: boolean) {
    if (approve && !(await confirm())) return;
    const { data, error } = await supabase.rpc("decide_authorization", { p_id: r.id, p_approve: approve, p_note: note[r.id] ?? "" });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(data === "utilizada" ? "Aprovado e executado" : approve ? "Aprovado — o funcionário pode concluir a operação" : "Recusado");
    qc.invalidateQueries({ queryKey: ["authorizations"] }); qc.invalidateQueries({ queryKey: ["pending_count"] });
    qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["dashboard"] });
  }
  async function cancelMine(id: string) {
    const { error } = await supabase.rpc("cancel_my_request", { p_id: id });
    if (error) { toast.error(errMsg(error)); return; } qc.invalidateQueries({ queryKey: ["authorizations"] });
  }

  return (
    <>
      <PageHeader title="Autorizações" description={isOwner ? "Aprove ou recuse operações sensíveis. Cada aprovação vale para uma única operação." : "Suas solicitações ao proprietário."} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="mb-4">
        <TabsList><TabsTrigger value="pendente">Pendentes</TabsTrigger><TabsTrigger value="todas">Histórico</TabsTrigger></TabsList>
      </Tabs>
      <div className="grid gap-4 lg:grid-cols-2">
        {pagination.pageItems.map((r) => {
          const p = prod(r.payload["product_id"]);
          return (
            <Panel key={r.id} className={r.status === "pendente" ? "border-warning" : ""}>
              <div className="flex items-start justify-between gap-2">
                <div><h3 className="font-semibold">{AUTH_TYPE_LABELS[r.type]}</h3>
                  <p className="text-sm text-muted-foreground">{name(r.requested_by)} · {dt(r.requested_at)}</p></div>
                <Badge variant={r.status === "pendente" ? "default" : r.status === "recusada" ? "destructive" : "secondary"}>{AUTH_STATUS_LABELS[r.status]}</Badge>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                {p && <><dt className="text-muted-foreground">Produto</dt><dd>{p.description}</dd>
                  <dt className="text-muted-foreground">Preço original</dt><dd className="tabular">{brl(p.sale_price)}</dd></>}
                {r.type === "desconto" && <><dt className="text-muted-foreground">Desconto solicitado</dt><dd className="tabular font-semibold">{brl(r.amount)}</dd>
                  {r.payload["subtotal"] != null && <><dt className="text-muted-foreground">Subtotal da venda</dt><dd className="tabular">{brl(Number(r.payload["subtotal"]))}</dd>
                    <dt className="text-muted-foreground">Valor final</dt><dd className="tabular">{brl(Number(r.payload["subtotal"]) - Number(r.amount))}</dd></>}</>}
                {r.type === "cancelamento_venda" && <><dt className="text-muted-foreground">Valor da venda</dt><dd className="tabular font-semibold">{brl(r.amount)}</dd></>}
                {(r.type === "ajuste_estoque" || r.type === "baixa_mercadoria") && <><dt className="text-muted-foreground">Quantidade</dt><dd className="tabular font-semibold">{qty(r.amount)}</dd></>}
                {r.type === "alteracao_preco" && <><dt className="text-muted-foreground">Preço solicitado</dt><dd className="tabular font-semibold">{brl(r.amount)}</dd></>}
                {r.type === "divergencia_inventario" && <><dt className="text-muted-foreground">Inventário</dt><dd>{String(r.payload["name"])} ({String(r.payload["items"])} itens)</dd></>}
                <dt className="text-muted-foreground">Motivo</dt><dd>{r.reason}</dd>
                {r.decided_by && <><dt className="text-muted-foreground">Decidido por</dt><dd>{name(r.decided_by)} · {dt(r.decided_at)}</dd></>}
                {r.decision_note && <><dt className="text-muted-foreground">Observação</dt><dd>{r.decision_note}</dd></>}
              </dl>
              {r.type === "divergencia_inventario" && isOwner && <Button className="mt-3" size="sm" variant="outline" onClick={() => setInv(String(r.payload["count_id"]))}>Ver divergências</Button>}
              {r.type === "alteracao_preco" && r.status === "aprovada" && isOwner && <p className="mt-2 text-xs text-muted-foreground">Altere o preço em Produtos.</p>}
              {r.status === "pendente" && isOwner && (
                <div className="mt-4 space-y-2">
                  <Textarea placeholder="Observação (opcional)" value={note[r.id] ?? ""} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} rows={2} />
                  <div className="flex gap-2">
                    <Button variant="success" className="flex-1" onClick={() => decide(r, true)}><Check /> Aprovar</Button>
                    <Button variant="destructive" className="flex-1" onClick={() => decide(r, false)}><X /> Recusar</Button>
                  </div>
                </div>
              )}
              {r.status === "pendente" && !isOwner && <Button className="mt-3" size="sm" variant="outline" onClick={() => cancelMine(r.id)}>Cancelar solicitação</Button>}
            </Panel>
          );
        })}
        {!list.data?.length && <p className="text-muted-foreground">Nenhuma solicitação {tab === "pendente" ? "pendente" : "registrada"}.</p>}
      </div>
      <div className="mt-4"><TablePagination page={pagination.page} pageSize={pagination.pageSize} pageCount={pagination.pageCount} total={pagination.total} onPage={pagination.setPage} onPageSize={pagination.setPageSize} itemLabel="solicitações" /></div>

      <Dialog open={!!inv} onOpenChange={(o) => !o && setInv(null)}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Divergências do inventário</DialogTitle></DialogHeader>
          <table className="w-full text-sm"><thead><tr className="text-left text-muted-foreground"><th>Produto</th><th className="text-right">Sistema</th><th className="text-right">Contado</th><th className="text-right">Dif.</th></tr></thead>
            <tbody>{divergence.data?.map((d) => (
              <tr key={d.product_id} className="border-t"><td className="py-1.5">{d.description}</td><td className="tabular text-right">{qty(d.expected)}</td><td className="tabular text-right">{qty(d.counted)}</td>
                <td className={`tabular text-right font-semibold ${Number(d.difference) < 0 ? "text-destructive" : Number(d.difference) > 0 ? "text-success" : ""}`}>{qty(d.difference)}</td></tr>
            ))}</tbody></table>
          {(invNotes.data?.length ?? 0) > 0 && (<div className="mt-4"><h3 className="text-sm font-semibold">Observações do conferente</h3>
            <ul className="mt-1 space-y-1 text-sm">{invNotes.data!.map((n) => <li key={n.product_id}>{prod(n.product_id)?.description}: <span className="text-muted-foreground">{n.note}</span></li>)}</ul></div>)}
          {(invFlags.data?.length ?? 0) > 0 && (<div className="mt-4"><h3 className="text-sm font-semibold">Divergências sinalizadas</h3>
            <ul className="mt-1 space-y-1 text-sm">{invFlags.data!.map((f) => <li key={f.id}>{({ nao_cadastrado: "Não cadastrado", info_incorreta: "Informação incorreta", quantidade: "Quantidade", outro: "Outro" } as Record<string, string>)[f.kind] ?? f.kind}{f.product_id ? ` · ${prod(f.product_id)?.description ?? ""}` : ""}{f.barcode ? ` · ${f.barcode}` : ""} — {name(f.created_by)}: <span className="text-muted-foreground">{f.note}</span></li>)}</ul></div>)}
        </DialogContent>
      </Dialog>
      {dialog}
    </>
  );
}
