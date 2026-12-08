import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Camera, CheckCircle2, ScanBarcode } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { brl, errMsg, qty } from "@/lib/format";
import { CHECK_LABELS, lineStatus } from "@/lib/nfe";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Draft = { q: string; s: string; n: string; photos: string[] };
const CHOICES = ["ok", "produto_diferente", "danificado", "vencido", "nao_chegou"];

export function InvoiceConference({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const [sel, setSel] = useState<string | null>(null);
  const [scan, setScan] = useState("");
  const [hit, setHit] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, Draft>>({});
  const invoices = useQuery({
    queryKey: ["incoming_invoices", companyId, "conferencia"],
    queryFn: async () => {
      const { data, error } = await supabase.from("incoming_invoices").select("id, number, supplier_name, items_count").eq("company_id", companyId).eq("conference_status", "em_andamento").order("received_at");
      if (error) throw error; return data;
    },
  });
  const items = useQuery({
    queryKey: ["incoming_invoice_items", sel], enabled: !!sel,
    queryFn: async () => {
      const { data, error } = await supabase.from("incoming_invoice_items").select("*").eq("invoice_id", sel!).order("line");
      if (error) throw error; return data;
    },
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["incoming_invoice_items", sel] }); qc.invalidateQueries({ queryKey: ["incoming_invoices"] }); };

  async function save(id: string, invoiced: number) {
    const d = draft[id]; if (!d) return;
    const received = d.s === "nao_chegou" ? 0 : Number(d.q.replace(",", "."));
    if (!Number.isFinite(received) || received < 0) { toast.error("Quantidade inválida"); return; }
    const { error } = await supabase.rpc("check_invoice_item", { p_item: id, p_received: received, p_status: d.s, p_note: d.n, p_photos: d.photos });
    if (error) { toast.error(errMsg(error)); return; }
    const st = lineStatus(invoiced, received, d.s);
    if (st === "ok") toast.success("Item correto"); else toast.warning(`Divergência: ${CHECK_LABELS[st]}`);
    refresh();
  }
  async function upload(id: string, files: FileList | null) {
    if (!files?.length || !sel) return;
    const d = draft[id]; const paths = [...(d?.photos ?? [])];
    for (const f of Array.from(files)) {
      const path = `${companyId}/${sel}/${id}-${crypto.randomUUID()}.${f.name.split(".").pop() ?? "jpg"}`;
      const { error } = await supabase.storage.from("invoice-photos").upload(path, f);
      if (error) { toast.error(errMsg(error)); return; }
      paths.push(path);
    }
    setDraft((x) => ({ ...x, [id]: { ...(x[id] ?? { q: "", s: "ok", n: "" }), photos: paths } }));
    toast.success("Foto anexada — salve o item para registrar");
  }
  async function finish() {
    const { data, error } = await supabase.rpc("finish_invoice_conference", { p_invoice: sel! });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(data === "divergente" ? "Conferência enviada com divergências ao responsável" : "Conferência concluída sem divergências");
    setSel(null); refresh();
  }
  function onScan(e: React.FormEvent) {
    e.preventDefault();
    const code = scan.trim(); setScan("");
    const it = items.data?.find((i) => i.barcode === code || i.code === code);
    if (!it) { toast.error("Código não consta nesta nota — sinalize como produto diferente se chegou"); return; }
    setHit(it.id);
    document.getElementById(`nfe-item-${it.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  if (!invoices.data?.length) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Nenhuma nota fiscal liberada para conferência agora.</p>;
  const list = items.data ?? [];
  const pending = list.filter((i) => i.check_status === "pendente").length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {invoices.data.map((n) => (
          <button key={n.id} type="button" onClick={() => setSel(n.id)} className={`rounded-md border px-3 py-2 text-left text-xs ${n.id === sel ? "border-primary bg-primary/10" : "bg-card"}`}>
            <span className="block font-semibold">NF-e {n.number}</span><span className="text-muted-foreground">{n.supplier_name} · {n.items_count} itens</span>
          </button>
        ))}
      </div>
      {sel && (
        <div className="rounded-lg border bg-card">
          <div className="flex flex-wrap items-center gap-3 border-b p-4">
            <form onSubmit={onScan} className="relative min-w-0 flex-1">
              <ScanBarcode className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" autoFocus value={scan} onChange={(e) => setScan(e.target.value)} placeholder="Leia o código de barras" aria-label="Leitor de código de barras" />
            </form>
            <span className="text-xs text-muted-foreground">{pending} pendente(s)</span>
            <Button onClick={finish} disabled={pending > 0}><CheckCircle2 /> Concluir conferência</Button>
          </div>
          <div className="divide-y">
            {list.map((i) => {
              const d = draft[i.id] ?? { q: i.received_qty != null ? String(i.received_qty) : "", s: ["produto_diferente", "danificado", "vencido", "nao_chegou"].includes(i.check_status) ? i.check_status : "ok", n: i.note ?? "", photos: i.photo_paths };
              const set = (p: Partial<Draft>) => setDraft((x) => ({ ...x, [i.id]: { ...d, ...p } }));
              const bad = i.check_status !== "ok" && i.check_status !== "pendente";
              return (
                <div id={`nfe-item-${i.id}`} key={i.id} className={`grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_380px] ${hit === i.id ? "ring-2 ring-primary" : ""} ${bad ? "bg-destructive/5" : ""}`}>
                  <div className="min-w-0">
                    <p className="font-medium">{i.line}. {i.description}</p>
                    <p className="text-xs text-muted-foreground">Barras {i.barcode ?? "—"} · Cód. {i.code ?? "—"} · Comprado {qty(Number(i.quantity))} {i.unit} · Unit. {brl(Number(i.unit_price))} · Total {brl(Number(i.total))}</p>
                    {i.check_status !== "pendente" && <Badge className="mt-2" variant={bad ? "destructive" : "secondary"}>{CHECK_LABELS[i.check_status]}{i.received_qty != null && ` · recebido ${qty(Number(i.received_qty))}`}</Badge>}
                  </div>
                  <div className="space-y-2">
                    <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2">
                      <Input inputMode="decimal" aria-label={`Quantidade recebida de ${i.description}`} placeholder="Recebido" value={d.s === "nao_chegou" ? "0" : d.q} disabled={d.s === "nao_chegou"} onChange={(e) => set({ q: e.target.value })} />
                      <Select value={d.s} onValueChange={(v) => set({ s: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{CHOICES.map((c) => <SelectItem key={c} value={c}>{c === "ok" ? "Produto correto" : CHECK_LABELS[c]}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <Input placeholder="Observação" value={d.n} onChange={(e) => set({ n: e.target.value })} />
                    <div className="flex items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1 text-xs text-primary"><Camera className="size-4" /> Foto ({d.photos.length})
                        <input type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => upload(i.id, e.target.files)} /></label>
                      <Button size="sm" className="ml-auto" onClick={() => save(i.id, Number(i.quantity))} disabled={d.s !== "nao_chegou" && !d.q}>Salvar item</Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
