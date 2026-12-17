import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowDownToLine, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { employeesQuery } from "@/lib/queries";
import { can } from "@/lib/roles";
import { dt, errMsg, qty } from "@/lib/format";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { TablePagination, usePagination } from "@/components/app/TablePagination";
import { StoreSelect } from "@/components/app/StoreSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/_app/estoque")({
  head: () => ({ meta: [{ title: "Estoque — MutPDV" }, { name: "description", content: "Saldos e movimentações de estoque." }, { property: "og:title", content: "Estoque — MutPDV" }, { property: "og:description", content: "Saldos e movimentações de estoque." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Estoque,
});

const MOV_LABEL: Record<string, string> = { entrada: "Entrada", saida: "Saída", perda: "Perda", ajuste: "Ajuste", venda: "Venda", cancelamento_venda: "Cancel. venda", inventario: "Inventário" };

function Estoque() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const isOwner = can(ctx.roles, "approve");
  const canEntry = can(ctx.roles, "stock_entry");
  const emps = useQuery(employeesQuery(ctx.company_id));
  const [store, setStore] = useState("");
  const [q, setQ] = useState("");
  const [dlg, setDlg] = useState<null | { mode: "entrada" | "ajuste"; productId: string; description: string }>(null);
  const [f, setF] = useState({ qty: "", reason: "", type: "perda" as "saida" | "perda" | "ajuste" });

  const levels = useQuery({
    queryKey: ["stock", store], enabled: !!store,
    queryFn: async () => {
      const all = [];
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase.from("stock_levels").select("quantity, product_id, products!inner(description, internal_code, barcode, min_stock, sale_unit, active, item_kind)").eq("store_id", store).order("product_id").range(from, from + 999);
        all.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return all;
    },
  });
  const moves = useQuery({
    queryKey: ["stock_moves", store], enabled: !!store,
    queryFn: async () => (await supabase.from("stock_movements").select("*, products(description)").eq("store_id", store).order("created_at", { ascending: false }).limit(200)).data ?? [],
  });
  const rows = useMemo(() => (levels.data ?? []).filter((r) => r.products.active && r.products.item_kind!=="service" && (!q || r.products.description.toLowerCase().includes(q.toLowerCase()) || r.products.barcode?.includes(q)))
    .sort((a, b) => a.products.description.localeCompare(b.products.description)), [levels.data, q]);
  const name = (id: string) => emps.data?.find((e) => e.user_id === id)?.name ?? "—";
  const pagination = usePagination(rows, 25);
  const movesPagination = usePagination(moves.data ?? [], 25);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!dlg) return;
    const n = Number(f.qty.replace(",", "."));
    let error;
    if (dlg.mode === "entrada") {
      ({ error } = await supabase.rpc("register_stock_entry", { p_store: store, p_product: dlg.productId, p_qty: n, p_reason: f.reason || "Entrada manual", p_idem: crypto.randomUUID() }));
    } else if (isOwner) {
      ({ error } = await supabase.rpc("owner_stock_adjustment", { p_store: store, p_product: dlg.productId, p_type: f.type, p_qty: n, p_reason: f.reason, p_idem: crypto.randomUUID() }));
    } else {
      const signed = f.type === "ajuste" ? n : -Math.abs(n);
      ({ error } = await supabase.rpc("request_authorization", { p_store: store, p_type: f.type === "perda" ? "baixa_mercadoria" : "ajuste_estoque",
        p_payload: { product_id: dlg.productId, quantity: signed, movement_type: f.type }, p_amount: signed, p_reason: f.reason }));
    }
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(dlg.mode === "entrada" || isOwner ? "Movimentação registrada" : "Solicitação enviada ao proprietário");
    setDlg(null); setF({ qty: "", reason: "", type: "perda" });
    qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["stock_moves"] });
  }

  return (
    <>
      <PageHeader title="Estoque" description="Todo movimento fica registrado e não pode ser apagado." actions={<StoreSelect value={store} onChange={setStore} />} />
      <Tabs defaultValue="saldos">
        <TabsList className="mb-4"><TabsTrigger value="saldos">Saldos</TabsTrigger><TabsTrigger value="mov">Movimentações</TabsTrigger></TabsList>
        <TabsContent value="saldos"><Panel>
          <Input placeholder="Buscar produto ou código de barras" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4 max-w-sm" />
          <div className="overflow-x-auto"><Table>
            <TableHeader><TableRow><TableHead>Produto</TableHead><TableHead className="text-right">Saldo</TableHead><TableHead className="text-right">Mínimo</TableHead><TableHead /><TableHead /></TableRow></TableHeader>
            <TableBody>{pagination.pageItems.map((r) => {
              const low = Number(r.products.min_stock) > 0 && Number(r.quantity) <= Number(r.products.min_stock);
              return (
                <TableRow key={r.product_id}>
                  <TableCell>{r.products.description}<div className="text-xs text-muted-foreground">{r.products.internal_code}</div></TableCell>
                  <TableCell className={`tabular text-right font-semibold ${Number(r.quantity) < 0 ? "text-destructive" : ""}`}>{qty(r.quantity)} {r.products.sale_unit}</TableCell>
                  <TableCell className="tabular text-right">{qty(r.products.min_stock)}</TableCell>
                  <TableCell>{low && <Badge variant="destructive">Baixo</Badge>}</TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    {canEntry && <Button size="sm" variant="ghost" onClick={() => setDlg({ mode: "entrada", productId: r.product_id, description: r.products.description })}><ArrowDownToLine /> Entrada</Button>}
                    <Button size="sm" variant="ghost" onClick={() => setDlg({ mode: "ajuste", productId: r.product_id, description: r.products.description })}><SlidersHorizontal /> {isOwner ? "Ajustar" : "Solicitar ajuste"}</Button>
                  </TableCell>
                </TableRow>);
            })}
            {!rows.length && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">Nenhum produto. Cadastre produtos primeiro.</TableCell></TableRow>}</TableBody>
          </Table></div>
          <div className="mt-4"><TablePagination page={pagination.page} pageSize={pagination.pageSize} pageCount={pagination.pageCount} total={pagination.total} onPage={pagination.setPage} onPageSize={pagination.setPageSize} itemLabel="produtos" /></div>
        </Panel></TabsContent>
        <TabsContent value="mov"><Panel>
          <div className="overflow-x-auto"><Table>
            <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Produto</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Qtd.</TableHead><TableHead className="text-right">Saldo</TableHead><TableHead>Usuário</TableHead><TableHead>Motivo</TableHead></TableRow></TableHeader>
            <TableBody>{movesPagination.pageItems.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="whitespace-nowrap text-xs">{dt(m.created_at)}</TableCell><TableCell>{m.products?.description}</TableCell>
                <TableCell><Badge variant="secondary">{MOV_LABEL[m.type]}</Badge>{m.authorization_id && <span className="ml-1 text-xs text-muted-foreground">autorizado</span>}</TableCell>
                <TableCell className={`tabular text-right ${Number(m.quantity) < 0 ? "text-destructive" : "text-success"}`}>{Number(m.quantity) > 0 ? "+" : ""}{qty(m.quantity)}</TableCell>
                <TableCell className="tabular text-right">{qty(m.balance_after)}</TableCell><TableCell className="text-sm">{name(m.created_by)}</TableCell>
                <TableCell className="max-w-xs truncate text-sm text-muted-foreground">{m.reason}</TableCell>
              </TableRow>))}</TableBody>
          </Table></div>
          <div className="mt-4"><TablePagination page={movesPagination.page} pageSize={movesPagination.pageSize} pageCount={movesPagination.pageCount} total={movesPagination.total} onPage={movesPagination.setPage} onPageSize={movesPagination.setPageSize} itemLabel="movimentações" /></div>
        </Panel></TabsContent>
      </Tabs>

      <Dialog open={!!dlg} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{dlg?.mode === "entrada" ? "Entrada de mercadoria" : isOwner ? "Ajuste de estoque" : "Solicitar ajuste ao proprietário"}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">{dlg?.description}</p>
          <form onSubmit={submit} className="space-y-3">
            {dlg?.mode === "ajuste" && <div className="space-y-1.5"><Label>Tipo</Label>
              <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v as typeof f.type })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="perda">Perda / baixa (avaria, vencido)</SelectItem><SelectItem value="saida">Saída (uso interno)</SelectItem><SelectItem value="ajuste">Ajuste (+/−)</SelectItem></SelectContent></Select></div>}
            <div className="space-y-1.5"><Label>Quantidade {dlg?.mode === "ajuste" && f.type === "ajuste" ? "(use − para reduzir)" : ""}</Label>
              <Input required type="number" step="0.001" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Motivo {dlg?.mode === "ajuste" && "*"}</Label>
              <Input required={dlg?.mode === "ajuste"} minLength={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder={dlg?.mode === "entrada" ? "Ex.: NF 1234 — fornecedor" : ""} /></div>
            <Button type="submit" className="w-full">{dlg?.mode === "ajuste" && !isOwner ? "Enviar solicitação" : "Registrar"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
