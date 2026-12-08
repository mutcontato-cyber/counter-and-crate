import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, ClipboardCheck, LogOut, Plus, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { companyQuery, useCompany } from "@/hooks/use-company";
import { productsQuery, storesQuery } from "@/lib/queries";
import { brl, errMsg, qty } from "@/lib/format";
import { hasPanelAccess, type AppRole } from "@/lib/roles";
import { BrandLogo } from "@/components/app/BrandLogo";
import { ChangePasswordDialog } from "@/components/app/ChangePasswordDialog";
import { InvoiceConference } from "@/components/conference/InvoiceConference";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const COUNT_ROLES: AppRole[] = ["proprietario", "gerente_geral", "estoquista", "conferente"];
const FLAG_LABELS: Record<string, string> = {
  nao_cadastrado: "Produto não cadastrado",
  info_incorreta: "Informação incorreta",
  quantidade: "Quantidade diferente",
  outro: "Outro",
};

export const Route = createFileRoute("/_authenticated/conferencia")({
  beforeLoad: async ({ context }) => {
    const c = await context.queryClient.ensureQueryData(companyQuery);
    if (!c.company_id || !c.active) throw redirect({ to: "/onboarding" });
    if (!c.roles?.some((r) => COUNT_ROLES.includes(r))) throw redirect({ to: "/painel" });
  },
  component: Conferencia,
});

function Conferencia() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const { data: stores } = useSuspenseQuery(storesQuery(ctx.company_id));
  const { data: products } = useSuspenseQuery(productsQuery(ctx.company_id));
  const activeStores = stores.filter((s) => s.active);
  const [store, setStore] = useState(ctx.employee?.store_id ?? activeStores[0]?.id ?? "");
  const [countId, setCountId] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const [mode, setMode] = useState<"nfe" | "estoque">("nfe");
  const [newName, setNewName] = useState("");
  const [edit, setEdit] = useState<Record<string, { q: string; n: string }>>({});
  const [flag, setFlag] = useState<{ kind: string; product: string | null; barcode: string; note: string } | null>(null);

  const counts = useQuery({
    queryKey: ["inventory_counts", ctx.company_id, store],
    enabled: !!store,
    queryFn: async () => {
      const { data, error } = await supabase.from("inventory_counts").select("*").eq("store_id", store).order("created_at", { ascending: false }).limit(30);
      if (error) throw error; return data;
    },
  });
  const current = counts.data?.find((c) => c.id === countId) ?? null;
  const items = useQuery({
    queryKey: ["inventory_count_items", countId],
    enabled: !!countId,
    queryFn: async () => {
      const { data, error } = await supabase.from("inventory_count_items").select("*").eq("count_id", countId!);
      if (error) throw error; return data;
    },
  });
  const flags = useQuery({
    queryKey: ["inventory_count_flags", countId],
    enabled: !!countId,
    queryFn: async () => {
      const { data, error } = await supabase.from("inventory_count_flags").select("*").eq("count_id", countId!).order("created_at", { ascending: false });
      if (error) throw error; return data;
    },
  });
  const stock = useQuery({
    queryKey: ["stock_levels", store],
    enabled: !!store,
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_levels").select("product_id, quantity").eq("store_id", store);
      if (error) throw error; return new Map(data.map((s) => [s.product_id, Number(s.quantity)]));
    },
  });

  const list = useMemo(() => {
    const t = term.trim().toLowerCase();
    const base = products.filter((p) => p.active && p.item_kind !== "servico");
    if (!t) return base.slice(0, 60);
    return base.filter((p) => [p.description, p.internal_code, p.barcode, p.brand, p.categories?.name].some((v) => v?.toLowerCase().includes(t))).slice(0, 60);
  }, [products, term]);
  const countedMap = new Map((items.data ?? []).map((i) => [i.product_id, i]));
  const open = current?.status === "aberta";
  const divergences = (items.data ?? []).filter((i) => Number(i.counted_qty) !== (stock.data?.get(i.product_id) ?? 0));

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["inventory_count_items", countId] });
    qc.invalidateQueries({ queryKey: ["inventory_count_flags", countId] });
    qc.invalidateQueries({ queryKey: ["inventory_counts", ctx.company_id, store] });
  };

  async function create() {
    const { data, error } = await supabase.rpc("create_inventory", { p_store: store, p_name: newName || `Conferência ${new Date().toLocaleDateString("pt-BR")}` });
    if (error) { toast.error(errMsg(error)); return; }
    setNewName(""); setCountId(data); refresh();
  }
  async function save(productId: string) {
    const e = edit[productId]; if (!e || !countId) return;
    const n = Number(e.q.replace(",", "."));
    if (!Number.isFinite(n) || n < 0) { toast.error("Quantidade inválida"); return; }
    let { error } = await supabase.rpc("upsert_count_item", { p_count: countId, p_product: productId, p_qty: n });
    if (!error) ({ error } = await supabase.rpc("count_item_note", { p_count: countId, p_product: productId, p_note: e.n }));
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Conferido"); refresh();
  }
  async function sendFlag() {
    if (!flag || !countId) return;
    const { error } = await supabase.rpc("flag_count_issue", { p_count: countId, p_kind: flag.kind, p_product: flag.product as string, p_barcode: flag.barcode, p_note: flag.note });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Divergência sinalizada ao responsável"); setFlag(null); refresh();
  }
  async function submit() {
    if (!countId) return;
    const { error } = await supabase.rpc("submit_inventory", { p_count: countId });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Conferência enviada para aprovação do responsável"); refresh();
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-sidebar text-sidebar-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-4">
            <BrandLogo surface="dark" height={32} />
            <div>
              <h1 className="text-sm font-semibold">Conferência de produtos</h1>
              <p className="text-xs text-sidebar-foreground/60">{ctx.company_name} · {ctx.employee?.name ?? ""}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasPanelAccess(ctx.roles) ? (
              <Button asChild variant="ghost" size="sm" className="text-sidebar-foreground"><Link to="/painel"><ArrowLeft /> Sistema</Link></Button>
            ) : (
              <div className="text-sidebar-foreground"><ChangePasswordDialog /></div>
            )}
            <Button variant="ghost" size="sm" className="text-sidebar-foreground" onClick={async () => { await supabase.auth.signOut(); window.location.href = "/auth"; }}><LogOut /> Sair</Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 p-5">
        <div className="flex gap-2">
          <Button variant={mode === "nfe" ? "default" : "outline"} onClick={() => setMode("nfe")}>Notas fiscais recebidas</Button>
          <Button variant={mode === "estoque" ? "default" : "outline"} onClick={() => setMode("estoque")}>Conferência de estoque</Button>
        </div>
        {mode === "nfe" ? <InvoiceConference companyId={ctx.company_id} /> : <>
        <section className="grid gap-4 rounded-lg border bg-card p-4 md:grid-cols-[220px_minmax(0,1fr)_auto] md:items-end">
          <div>
            <Label>Loja</Label>
            <Select value={store} onValueChange={(v) => { setStore(v); setCountId(null); }}>
              <SelectTrigger><SelectValue placeholder="Escolha a loja" /></SelectTrigger>
              <SelectContent>{activeStores.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="conf-name">Nova conferência</Label>
            <Input id="conf-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Ex.: Recebimento fornecedor X" />
          </div>
          <Button onClick={create} disabled={!store}><Plus /> Iniciar conferência</Button>
        </section>

        <section className="flex flex-wrap gap-2">
          {(counts.data ?? []).map((c) => (
            <button key={c.id} type="button" onClick={() => setCountId(c.id)}
              className={`rounded-md border px-3 py-2 text-left text-xs ${c.id === countId ? "border-primary bg-primary/10" : "bg-card"}`}>
              <span className="block font-semibold">{c.name}</span>
              <span className="text-muted-foreground">{c.status === "aberta" ? "Em andamento" : c.status === "enviada" ? "Enviada" : c.status}</span>
            </button>
          ))}
          {counts.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma conferência nesta loja ainda.</p>}
        </section>

        {current && (
          <>
            <section className="grid gap-3 sm:grid-cols-3">
              <Stat label="Itens conferidos" value={String(items.data?.length ?? 0)} />
              <Stat label="Com divergência de quantidade" value={String(divergences.length)} warn={divergences.length > 0} />
              <Stat label="Divergências sinalizadas" value={String(flags.data?.length ?? 0)} warn={(flags.data?.length ?? 0) > 0} />
            </section>

            <section className="rounded-lg border bg-card">
              <div className="flex flex-wrap items-center gap-3 border-b p-4">
                <div className="relative min-w-0 flex-1">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input className="pl-9" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar por nome, código, código de barras ou categoria" autoFocus />
                </div>
                {open && (
                  <>
                    <Button variant="outline" onClick={() => setFlag({ kind: "nao_cadastrado", product: null, barcode: term, note: "" })}><AlertTriangle /> Item não cadastrado</Button>
                    <Button onClick={submit} disabled={!items.data?.length}><Send /> Enviar ao responsável</Button>
                  </>
                )}
              </div>
              <div className="divide-y">
                {list.map((p) => {
                  const done = countedMap.get(p.id);
                  const expected = stock.data?.get(p.id) ?? 0;
                  const e = edit[p.id] ?? { q: done ? String(done.counted_qty) : "", n: done?.note ?? "" };
                  const diff = done ? Number(done.counted_qty) - expected : null;
                  return (
                    <div key={p.id} className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_300px]">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{p.description}</p>
                        <p className="text-xs text-muted-foreground">
                          Cód. {p.internal_code} · Barras {p.barcode || "—"} · {p.categories?.name || "Sem categoria"} · {brl(Number(p.sale_price))} · Sistema: {qty(expected)} {p.sale_unit}
                        </p>
                        {done && (
                          <Badge variant={diff === 0 ? "secondary" : "destructive"} className="mt-2">
                            {diff === 0 ? <><Check className="size-3" /> Confere</> : `Diferença ${diff! > 0 ? "+" : ""}${qty(diff!)}`}
                          </Badge>
                        )}
                      </div>
                      {open ? (
                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <Input inputMode="decimal" aria-label={`Quantidade contada de ${p.description}`} placeholder="Qtd. contada" value={e.q}
                              onChange={(ev) => setEdit({ ...edit, [p.id]: { ...e, q: ev.target.value } })} />
                            <Button onClick={() => save(p.id)} disabled={!e.q}><ClipboardCheck /> Salvar</Button>
                          </div>
                          <Input placeholder="Observação (opcional)" value={e.n} onChange={(ev) => setEdit({ ...edit, [p.id]: { ...e, n: ev.target.value } })} />
                          <button type="button" className="text-xs text-destructive underline" onClick={() => setFlag({ kind: "info_incorreta", product: p.id, barcode: p.barcode ?? "", note: "" })}>Sinalizar divergência</button>
                        </div>
                      ) : done?.note ? <p className="text-xs text-muted-foreground">Obs.: {done.note}</p> : null}
                    </div>
                  );
                })}
                {list.length === 0 && <p className="p-6 text-sm text-muted-foreground">Nenhum produto encontrado. Se o item não está cadastrado, use “Item não cadastrado”.</p>}
              </div>
            </section>

            {(flags.data?.length ?? 0) > 0 && (
              <section className="rounded-lg border bg-card p-4">
                <h2 className="mb-3 text-sm font-semibold">Divergências sinalizadas</h2>
                <ul className="space-y-2 text-sm">
                  {flags.data!.map((f) => (
                    <li key={f.id} className="rounded-md border p-3">
                      <span className="font-medium">{FLAG_LABELS[f.kind] ?? f.kind}</span>
                      {f.product_id && <> · {products.find((p) => p.id === f.product_id)?.description}</>}
                      {f.barcode && <> · Barras {f.barcode}</>}
                      <p className="text-muted-foreground">{f.note}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
        </>}
      </main>

      <Dialog open={!!flag} onOpenChange={(o) => !o && setFlag(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Sinalizar divergência</DialogTitle></DialogHeader>
          {flag && (
            <div className="space-y-3">
              <div>
                <Label>Tipo</Label>
                <Select value={flag.kind} onValueChange={(v) => setFlag({ ...flag, kind: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(FLAG_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {flag.product && <p className="text-sm">Produto: {products.find((p) => p.id === flag.product)?.description}</p>}
              <div><Label htmlFor="flag-bar">Código de barras</Label><Input id="flag-bar" value={flag.barcode} onChange={(e) => setFlag({ ...flag, barcode: e.target.value })} /></div>
              <div><Label htmlFor="flag-note">Descrição</Label><Textarea id="flag-note" value={flag.note} onChange={(e) => setFlag({ ...flag, note: e.target.value })} placeholder="O que está diferente?" /></div>
              <Button className="w-full" onClick={sendFlag}>Enviar ao responsável</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${warn ? "text-destructive" : ""}`}>{value}</p>
    </div>
  );
}
