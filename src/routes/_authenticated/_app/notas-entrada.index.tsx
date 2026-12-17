import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { FiscalConnectorPanel } from "@/components/fiscal/FiscalConnectorPanel";
import { FiscalSummaries } from "@/components/fiscal/FiscalSummaries";
import { SupplierName } from "@/components/fiscal/SupplierName";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { brl, dt, errMsg } from "@/lib/format";
import { allInvoicePages, invoiceDate, monthRange, inInvoicePeriod } from "@/lib/invoice-view";
import { CONF_LABELS, STOCK_LABELS, fiscalLabel } from "@/lib/nfe";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { TablePagination, usePagination } from "@/components/app/TablePagination";
import { StoreSelect } from "@/components/app/StoreSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type S = { q?: string | undefined; conf?: string | undefined; from?: string | undefined; to?: string | undefined };
export const Route = createFileRoute("/_authenticated/_app/notas-entrada/")({
  validateSearch: (s: Record<string, unknown>): S => ({
    q: typeof s["q"] === "string" ? s["q"] : undefined,
    conf: typeof s["conf"] === "string" ? s["conf"] : undefined,
    from: typeof s["from"] === "string" ? s["from"] : undefined,
    to: typeof s["to"] === "string" ? s["to"] : undefined,
  }),
  head: () => ({ meta: [{ title: "Notas fiscais de entrada — MutPDV" }, { name: "description", content: "Consulte notas por mês, produtos e XML completo no MutPDV." }, { property: "og:title", content: "Notas fiscais de entrada — MutPDV" }, { property: "og:description", content: "Histórico mensal e detalhes das notas de entrada." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Notas,
});

function Notas() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const set = (patch: Partial<S>) => navigate({ to: ".", search: (p: S) => ({ ...p, ...patch }) });
  const [store, setStore] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const canImport = ctx.roles.some((r) => r === "proprietario" || r === "gerente_geral");

  const list = useQuery({
    queryKey: ["incoming_invoices", ctx.company_id],
    queryFn: () => allInvoicePages(async (start, end) => {
      const { data, error } = await supabase.from("incoming_invoices")
        .select("id, number, series, supplier_name, supplier_cnpj, issued_at, received_at, total, items_count, fiscal_status, conference_status, stock_status")
        .eq("company_id", ctx.company_id).order("issued_at", { ascending: false }).order("id").range(start, end);
      if (error) throw error; return data ?? [];
    }),
  });
  const all = list.data ?? [];
  const q = (search.q ?? "").toLowerCase();
  const rows = all.filter((n) =>
    (!q || n.number.includes(q) || n.supplier_name.toLowerCase().includes(q) || (n.supplier_cnpj ?? "").includes(q.replace(/\D/g, "") || "§")) &&
    (!search.conf || n.conference_status === search.conf) &&
    inInvoicePeriod(n.issued_at ?? n.received_at, search.from, search.to));

  async function onFiles(files: FileList | null) {
    if (!files?.length || !store) { if (!store) toast.error("Escolha a loja"); return; }
    setBusy(true);
    let ok = 0;
    for (const f of Array.from(files)) {
      const { error } = await supabase.rpc("import_incoming_invoice", { p_store: store, p_xml: await f.text() });
      if (error) toast.error(`${f.name}: ${errMsg(error)}`); else ok++;
    }
    setBusy(false);
    if (file.current) file.current.value = "";
    if (ok) toast.success(`${ok} nota(s) importada(s)`);
    qc.invalidateQueries({ queryKey: ["incoming_invoices"] });
  }

  const k = (f: (n: (typeof all)[number]) => boolean) => all.filter(f).length;
  const pagination = usePagination(rows, 25);
  return (
    <>
      <PageHeader title="Notas fiscais de entrada" description="Compras recebidas, conferência das mercadorias e entrada no estoque."
        actions={canImport && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48"><StoreSelect value={store} onChange={setStore} /></div>
            <input ref={file} type="file" accept=".xml,text/xml" multiple hidden onChange={(e) => onFiles(e.target.files)} />
            <Button onClick={() => file.current?.click()} disabled={busy}><FileUp /> {busy ? "Importando…" : "Importar XML"}</Button>
          </div>
        )} />
      {canImport && <FiscalConnectorPanel companyId={ctx.company_id} storeId={store} owner={ctx.roles.includes("proprietario")} from={search.from} to={search.to} />}
      <div className="mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Recebidas", all.length],
          ["Aguardando conferência", k((n) => n.conference_status === "nao_iniciada")],
          ["Em conferência", k((n) => n.conference_status === "em_andamento")],
          ["Com divergências", k((n) => n.conference_status === "divergente")],
          ["Aprovadas", k((n) => n.stock_status === "integral" || n.stock_status === "parcial")],
          ["Entrada pendente", k((n) => n.stock_status === "pendente" || n.stock_status === "bloqueada")],
        ].map(([l, v]) => <Panel key={l as string} className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="mt-1 text-2xl font-semibold">{v}</p></Panel>)}
      </div>
      <Panel>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-sm">Mês de emissão<Input type="month" aria-label="Mês de emissão" value={search.from?.endsWith("-01") ? search.from.slice(0, 7) : ""} onChange={e => { const range = monthRange(e.target.value); set({ from: range.from, to: range.to }); }} /></label>
          <Button variant="outline" onClick={() => set({ from: undefined, to: undefined })}>Todos os meses</Button>
          <p className="text-sm text-muted-foreground">{list.isPending ? "Carregando histórico…" : `${rows.length} nota(s) no período · ${all.length} no histórico`}</p>
        </div>
        {list.error && <div role="alert" className="mb-4 text-sm text-destructive">{errMsg(list.error)} <Button variant="outline" onClick={() => { void list.refetch(); }}>Tentar novamente</Button></div>}
        <div className="mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_160px_160px]">
          <Input placeholder="Número, fornecedor ou CNPJ" value={search.q ?? ""} onChange={(e) => set({ q: e.target.value || undefined })} />
          <Select value={search.conf ?? "all"} onValueChange={(v) => set({ conf: v === "all" ? undefined : v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas as conferências</SelectItem>{Object.entries(CONF_LABELS).map(([k2, v]) => <SelectItem key={k2} value={k2}>{v}</SelectItem>)}</SelectContent>
          </Select>
          <Input type="date" aria-label="Emitidas a partir de" value={search.from ?? ""} onChange={(e) => set({ from: e.target.value || undefined })} />
          <Input type="date" aria-label="Emitidas até" value={search.to ?? ""} onChange={(e) => set({ to: e.target.value || undefined })} />
        </div>
        {canImport && <FiscalSummaries key={`${ctx.company_id}:producao`} companyId={ctx.company_id} environment="producao" owner={ctx.roles.includes("proprietario")} from={search.from} to={search.to} />}
        <h3 className="mb-2 font-semibold">Notas com XML completo</h3>
        <Table>
          <TableHeader><TableRow><TableHead>Nota</TableHead><TableHead>Fornecedor</TableHead><TableHead>Emissão</TableHead><TableHead>Recebida</TableHead><TableHead className="text-right">Valor</TableHead><TableHead className="text-right">Itens</TableHead><TableHead>Fiscal</TableHead><TableHead>Conferência</TableHead><TableHead>Estoque</TableHead><TableHead>Detalhes</TableHead></TableRow></TableHeader>
          <TableBody>
            {pagination.pageItems.map((n) => (
              <TableRow key={n.id}>
                <TableCell><Link to="/notas-entrada/$id" params={{ id: n.id }} className="font-medium text-primary">{n.number}{n.series ? `/${n.series}` : ""}</Link></TableCell>
                <TableCell><SupplierName document={n.supplier_cnpj ?? ""} legalName={n.supplier_name} /></TableCell>
                <TableCell>{invoiceDate(n.issued_at)}</TableCell>
                <TableCell>{dt(n.received_at)}</TableCell>
                <TableCell className="tabular text-right">{brl(Number(n.total))}</TableCell>
                <TableCell className="tabular text-right">{n.items_count}</TableCell>
                <TableCell className="text-xs">{fiscalLabel(n.fiscal_status)}</TableCell>
                <TableCell><Badge variant={n.conference_status === "divergente" ? "destructive" : "secondary"}>{CONF_LABELS[n.conference_status]}</Badge></TableCell>
                <TableCell className="text-xs">{STOCK_LABELS[n.stock_status]}</TableCell>
                <TableCell><Link to="/notas-entrada/$id" params={{ id: n.id }} className="whitespace-nowrap text-sm text-primary underline">Ver detalhes</Link></TableCell>
              </TableRow>
            ))}
            {!list.isPending && !list.error && rows.length === 0 && <TableRow><TableCell colSpan={10} className="py-8 text-center text-muted-foreground">{all.length ? "Nenhuma nota com esses filtros." : "Nenhuma nota ainda. Importe o XML que o fornecedor enviou."}</TableCell></TableRow>}
          </TableBody>
        </Table>
        <div className="mt-4"><TablePagination page={pagination.page} pageSize={pagination.pageSize} pageCount={pagination.pageCount} total={pagination.total} onPage={pagination.setPage} onPageSize={pagination.setPageSize} itemLabel="notas" /></div>
        <p className="mt-4 text-xs text-muted-foreground">A situação fiscal vem do protocolo dentro do XML. A busca direta depende do conector instalado e de um A1 válido. Conferência e entrada no estoque continuam exigindo aprovação.</p>
      </Panel>
    </>
  );
}
