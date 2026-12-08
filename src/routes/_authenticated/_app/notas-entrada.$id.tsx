import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Download, PackageCheck, Play, Printer } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { productsQuery } from "@/lib/queries";
import { brl, dt, errMsg, qty } from "@/lib/format";
import { invoiceDate } from "@/lib/invoice-view";
import { InvoiceXmlViewer } from "@/components/fiscal/InvoiceXmlViewer";
import { InvoiceIdentity } from "@/components/fiscal/InvoiceIdentity";
import { InvoiceProblemActions } from "@/components/fiscal/FiscalProblemActions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CHECK_LABELS, CONF_LABELS, STOCK_LABELS, fiscalLabel } from "@/lib/nfe";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const invoiceQuery = (id: string) => ({
  queryKey: ["incoming_invoice", id],
  queryFn: async () => {
    const { data, error } = await supabase.from("incoming_invoices").select("*").eq("id", id).maybeSingle();
    if (error) throw error; if (!data) throw notFound(); return data;
  },
});

export const Route = createFileRoute("/_authenticated/_app/notas-entrada/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(invoiceQuery(params.id)),
  head: () => ({ meta: [{ title: "Nota fiscal de entrada — MutPDV" }, { name: "description", content: "Leia produtos, datas e todos os detalhes do XML da nota de entrada." }, { property: "og:title", content: "Detalhes da nota — MutPDV" }, { property: "og:description", content: "Produtos e XML completo da nota fiscal de entrada." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  errorComponent: ({ error }) => <p className="p-6">Erro: {error instanceof Error ? error.message : "falha ao carregar"}</p>,
  notFoundComponent: () => <p className="p-6">Nota não encontrada.</p>,
  component: Detalhe,
});

const EVENT_LABELS: Record<string, string> = {
  importada: "Nota importada", conferencia_iniciada: "Conferência iniciada", item_conferido: "Item conferido",
  conferencia_concluida: "Conferência concluída", item_vinculado: "Item vinculado a produto",
  entrada_aprovada: "Entrada no estoque aprovada", ocorrencia_fornecedor: "Ocorrência para o fornecedor",
};
const MANIF = [
  ["Ciência da Emissão", "Informa à SEFAZ que você sabe que a nota existe. Pode permitir a liberação do XML completo. Não confirma o recebimento."],
  ["Confirmação da Operação", "Confirma que a compra aconteceu e a mercadoria foi recebida. Só deve ser feita após a conferência e sua aprovação."],
  ["Desconhecimento da Operação", "Use quando você não reconhece essa compra (nota emitida indevidamente contra seu CNPJ). Não use por falta ou avaria de produtos."],
  ["Operação não Realizada", "Use quando a compra foi combinada, mas não aconteceu (ex.: mercadoria recusada inteira e devolvida no ato). Exige justificativa."],
];

function Detalhe() {
  const { id } = Route.useParams();
  const ctx = useCompany();
  const qc = useQueryClient();
  const { data: inv } = useSuspenseQuery(invoiceQuery(id));
  const { data: products } = useSuspenseQuery(productsQuery(ctx.company_id));
  const owner = ctx.roles.includes("proprietario");
  const manager = owner || ctx.roles.includes("gerente_geral");
  const [showXml, setShowXml] = useState(false);
  const [occ, setOcc] = useState("");
  const items = useQuery({
    queryKey: ["incoming_invoice_items", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("incoming_invoice_items").select("*").eq("invoice_id", id).order("line");
      if (error) throw error; return data;
    },
  });
  const events = useQuery({
    queryKey: ["incoming_invoice_events", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("incoming_invoice_events").select("*").eq("invoice_id", id).order("created_at", { ascending: false });
      if (error) throw error; return data;
    },
  });
  const emps = useQuery({
    queryKey: ["employees", ctx.company_id],
    queryFn: async () => { const { data, error } = await supabase.from("employees").select("user_id, name").eq("company_id", ctx.company_id); if (error) throw error; return data; },
  });
  const who = (u: string | null) => emps.data?.find((e) => e.user_id === u)?.name ?? "—";
  const refresh = () => ["incoming_invoice", "incoming_invoice_items", "incoming_invoice_events", "incoming_invoices"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  async function call(fn: () => PromiseLike<{ error: unknown }>, ok: string) {
    const { error } = await fn();
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(ok); refresh();
  }
  async function photo(path: string) {
    const { data, error } = await supabase.storage.from("invoice-photos").createSignedUrl(path, 300);
    if (error) { toast.error(errMsg(error)); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }
  function downloadXml() {
    const url = URL.createObjectURL(new Blob([inv.xml], { type: "application/xml" }));
    const a = document.createElement("a"); a.href = url; a.download = `NFe${inv.access_key}.xml`; a.click(); URL.revokeObjectURL(url);
  }
  const divergent = (items.data ?? []).filter((i) => i.check_status !== "ok" && i.check_status !== "pendente");
  const entered = inv.stock_status === "integral" || inv.stock_status === "parcial";

  return (
    <>
      <Link to="/notas-entrada" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground print:hidden"><ArrowLeft className="size-4" /> Notas de entrada</Link>
      <PageHeader title={`NF-e ${inv.number}${inv.series ? "/" + inv.series : ""} · ${inv.supplier_name}`}
        description={`CNPJ ${inv.supplier_cnpj ?? "—"} · Emissão ${invoiceDate(inv.issued_at)} · Chave ${inv.access_key}`}
        actions={<div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" onClick={() => setShowXml(true)}>Ver detalhes do XML</Button>
          {manager&&<InvoiceProblemActions xml={inv.xml} companyId={ctx.company_id} accessKey={inv.access_key} issuer={inv.supplier_name} amount={Number(inv.total)} owner={owner} invoiceId={id} />}
          <Button variant="outline" onClick={downloadXml}><Download /> XML</Button>
          <Button variant="outline" onClick={() => window.print()}><Printer /> Relatório</Button>
          {manager && inv.conference_status === "nao_iniciada" && <Button onClick={() => call(() => supabase.rpc("start_invoice_conference", { p_invoice: id }), "Conferência liberada para o conferente")}><Play /> Iniciar conferência</Button>}
        </div>} />

      <Dialog open={showXml} onOpenChange={setShowXml}><DialogContent className="max-h-[90dvh] max-w-5xl overflow-y-auto"><DialogHeader><DialogTitle>Detalhes do XML — NF-e {inv.number}</DialogTitle><DialogDescription>Produtos, data de emissão e conteúdo integral do arquivo recebido.</DialogDescription></DialogHeader><InvoiceXmlViewer xml={inv.xml} /></DialogContent></Dialog>
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-4"><InvoiceIdentity xml={inv.xml} /></div>
        <Panel className="p-4"><p className="text-xs text-muted-foreground">Valor total</p><p className="mt-1 text-xl font-semibold">{brl(Number(inv.total))}</p></Panel>
        <Panel className="p-4"><p className="text-xs text-muted-foreground">Situação fiscal</p><p className="mt-1 font-medium">{fiscalLabel(inv.fiscal_status)}</p>{inv.protocol && <p className="text-xs text-muted-foreground">Protocolo {inv.protocol}</p>}</Panel>
        <Panel className="p-4"><p className="text-xs text-muted-foreground">Conferência</p><Badge className="mt-1" variant={inv.conference_status === "divergente" ? "destructive" : "secondary"}>{CONF_LABELS[inv.conference_status]}</Badge></Panel>
        <Panel className="p-4"><p className="text-xs text-muted-foreground">Estoque</p><p className="mt-1 font-medium">{STOCK_LABELS[inv.stock_status]}</p>{inv.approved_by && <p className="text-xs text-muted-foreground">por {who(inv.approved_by)}</p>}</Panel>
      </div>

      <Panel className="mb-5">
        <h2 className="mb-3 font-semibold">Produtos ({items.data?.length ?? 0}) {divergent.length > 0 && <Badge variant="destructive" className="ml-2">{divergent.length} divergência(s)</Badge>}</h2>
        {items.isPending && <p role="status" className="mb-3 text-sm">Carregando produtos da nota…</p>}
        {items.error && <p role="alert" className="mb-3 text-sm text-destructive">{errMsg(items.error)}</p>}
        <div className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead>#</TableHead><TableHead>Produto na nota</TableHead><TableHead>Un.</TableHead><TableHead className="text-right">Faturado</TableHead><TableHead className="text-right">Recebido</TableHead><TableHead className="text-right">Unitário</TableHead><TableHead className="text-right">Desc.</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Conferência</TableHead><TableHead>Produto no sistema</TableHead></TableRow></TableHeader>
          <TableBody>
            {(items.data ?? []).map((i) => {
              const bad = i.check_status !== "ok" && i.check_status !== "pendente";
              return (
                <TableRow key={i.id} className={bad ? "bg-destructive/5" : ""}>
                  <TableCell>{i.line}</TableCell>
                  <TableCell className="min-w-56"><span className="block">{i.description}</span><span className="text-xs text-muted-foreground">Cód. {i.code ?? "—"} · Barras {i.barcode ?? "—"} · NCM {i.ncm ?? "—"} · CFOP {i.cfop ?? "—"}</span>
                    {Object.keys(i.taxes as object).length > 0 && <span className="block text-xs text-muted-foreground">Impostos: {Object.entries(i.taxes as Record<string, number>).map(([k, v]) => `${k.toUpperCase()} ${brl(v)}`).join(" · ")}</span>}
                    {i.note && <span className="block text-xs">Obs.: {i.note}</span>}
                    {i.photo_paths.map((p, n) => <button key={p} type="button" className="mr-2 text-xs text-primary underline" onClick={() => photo(p)}>Foto {n + 1}</button>)}
                  </TableCell>
                  <TableCell>{i.unit}</TableCell>
                  <TableCell className="tabular text-right">{qty(Number(i.quantity))}</TableCell>
                  <TableCell className={`tabular text-right ${bad ? "font-semibold text-destructive" : ""}`}>{i.received_qty == null ? "—" : qty(Number(i.received_qty))}</TableCell>
                  <TableCell className="tabular text-right">{brl(Number(i.unit_price))}</TableCell>
                  <TableCell className="tabular text-right">{brl(Number(i.discount))}</TableCell>
                  <TableCell className="tabular text-right">{brl(Number(i.total))}</TableCell>
                  <TableCell><Badge variant={bad ? "destructive" : "secondary"}>{CHECK_LABELS[i.check_status]}</Badge>{i.checked_by && <span className="block text-xs text-muted-foreground">{who(i.checked_by)}</span>}</TableCell>
                  <TableCell className="min-w-48">
                    {owner && !entered ? (
                      <Select value={i.product_id ?? "none"} onValueChange={(v) => call(() => supabase.rpc("link_invoice_item", { p_item: i.id, p_product: (v === "none" ? null : v) as string }), "Produto vinculado")}>
                        <SelectTrigger><SelectValue placeholder="Vincular" /></SelectTrigger>
                        <SelectContent><SelectItem value="none">Não vinculado</SelectItem>{products.filter((p) => p.item_kind !== "servico").map((p) => <SelectItem key={p.id} value={p.id}>{p.description}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : <span className="text-sm">{products.find((p) => p.id === i.product_id)?.description ?? "—"}{i.entered_qty != null && <span className="block text-xs text-muted-foreground">Entrou: {qty(Number(i.entered_qty))}</span>}</span>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        </div>
        {owner && !entered && (inv.conference_status === "concluida" || inv.conference_status === "divergente") && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4 print:hidden">
            <p className="mr-auto text-sm text-muted-foreground">{inv.conference_status === "divergente" ? "Há divergências: a entrada integral está bloqueada. A parcial lança só o que chegou em boas condições." : "Conferência sem divergências."}</p>
            <Button variant="outline" onClick={() => confirm("Dar entrada parcial (apenas o que foi recebido corretamente)?") && call(() => supabase.rpc("approve_invoice_entry", { p_invoice: id, p_mode: "parcial" }), "Entrada parcial lançada")}>Entrada parcial</Button>
            <Button disabled={inv.conference_status === "divergente"} onClick={() => confirm("Dar entrada integral de todos os itens?") && call(() => supabase.rpc("approve_invoice_entry", { p_invoice: id, p_mode: "integral" }), "Entrada integral lançada")}><PackageCheck /> Entrada integral</Button>
          </div>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2 print:hidden">
        <Panel>
          <h2 className="mb-2 font-semibold">Manifestação do Destinatário</h2>
          <p className="mb-3 text-sm text-muted-foreground">Use Problema com a nota / recusa para declarar compra desconhecida ou recusa total, após conectar o A1. Manifestação não cancela a nota do fornecedor, e nada é enviado sem sua aprovação individual.</p>
          <ul className="space-y-2 text-sm">{MANIF.map(([t, d]) => <li key={t} className="rounded-md border p-3"><span className="font-medium">{t}</span><p className="text-muted-foreground">{d}</p></li>)}</ul>
          {divergent.length > 0 && <p className="mt-3 rounded-md bg-muted p-3 text-sm">Falta, sobra ou avaria não justificam Desconhecimento nem Operação não Realizada. Nesses casos, registre a ocorrência, envie o relatório ao fornecedor e combine a devolução parcial (NF-e de devolução) ou o abatimento.</p>}
        </Panel>
        <Panel>
          <h2 className="mb-2 font-semibold">Ocorrências e histórico</h2>
          {manager && <div className="mb-4 space-y-2"><Textarea placeholder="Registrar ocorrência para o fornecedor (ex.: faltaram 5 caixas, combinado abatimento)" value={occ} onChange={(e) => setOcc(e.target.value)} />
            <Button size="sm" disabled={occ.trim().length < 3} onClick={() => call(() => supabase.rpc("log_invoice_occurrence", { p_invoice: id, p_note: occ }), "Ocorrência registrada").then(() => setOcc(""))}>Registrar ocorrência</Button></div>}
          <ul className="max-h-96 space-y-2 overflow-y-auto text-sm">
            {(events.data ?? []).map((e) => { const d = e.details as Record<string, unknown>; return (
              <li key={e.id} className="border-b pb-2"><span className="font-medium">{EVENT_LABELS[e.action] ?? e.action}</span> · {who(e.user_id)} · <span className="text-muted-foreground">{dt(e.created_at)}</span>
                {e.action === "item_conferido" && <p className="text-xs text-muted-foreground">Item {String(d["linha"])}: {CHECK_LABELS[String(d["situacao"])]} — recebido {String(d["recebido"])} de {String(d["faturado"])}</p>}
                {e.action === "ocorrencia_fornecedor" && <p className="text-xs">{String(d["texto"])}</p>}
              </li>); })}
          </ul>
        </Panel>
      </div>
    </>
  );
}
