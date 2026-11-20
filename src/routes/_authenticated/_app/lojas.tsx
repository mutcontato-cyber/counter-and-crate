import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { storesQuery } from "@/lib/queries";
import { errMsg } from "@/lib/format";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/_authenticated/_app/lojas")({
  head: () => ({ meta: [{ title: "Lojas — Gôndola" }, { name: "description", content: "Lojas e caixas da empresa." }, { property: "og:title", content: "Lojas — Gôndola" }, { property: "og:description", content: "Lojas e caixas da empresa." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Lojas,
});

function Lojas() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const stores = useQuery(storesQuery(ctx.company_id));
  const regs = useQuery({
    queryKey: ["registers", ctx.company_id],
    queryFn: async () => (await supabase.from("cash_registers").select("*").eq("company_id", ctx.company_id).order("name")).data ?? [],
  });
  const [n, setN] = useState({ name: "", code: "", address: "" });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("stores").insert({ company_id: ctx.company_id, name: n.name.trim(), code: n.code.trim() || null, address: n.address.trim() || null });
    if (error) { toast.error(errMsg(error)); return; }
    setN({ name: "", code: "", address: "" }); toast.success("Loja criada com o Caixa 01");
    qc.invalidateQueries({ queryKey: ["stores"] }); qc.invalidateQueries({ queryKey: ["registers"] });
  }
  async function toggle(id: string, active: boolean) {
    const { error } = await supabase.from("stores").update({ active }).eq("id", id);
    if (error) { toast.error(errMsg(error)); return; } qc.invalidateQueries({ queryKey: ["stores"] });
  }
  async function addRegister(storeId: string) {
    const count = regs.data?.filter((r) => r.store_id === storeId).length ?? 0;
    const { error } = await supabase.from("cash_registers").insert({ company_id: ctx.company_id, store_id: storeId, name: `Caixa ${String(count + 1).padStart(2, "0")}` });
    if (error) { toast.error(errMsg(error)); return; } qc.invalidateQueries({ queryKey: ["registers"] });
  }

  return (
    <>
      <PageHeader title="Lojas" description="Cada loja tem seu estoque e seus caixas separados." />
      <Panel className="mb-6">
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <Input required minLength={2} placeholder="Nome da loja" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} className="max-w-xs" />
          <Input placeholder="Código" value={n.code} onChange={(e) => setN({ ...n, code: e.target.value })} className="w-28" />
          <Input placeholder="Endereço" value={n.address} onChange={(e) => setN({ ...n, address: e.target.value })} className="max-w-sm" />
          <Button type="submit"><Plus /> Adicionar loja</Button>
        </form>
      </Panel>
      <div className="grid gap-4 md:grid-cols-2">
        {stores.data?.map((s) => (
          <Panel key={s.id} className={s.active ? "" : "opacity-60"}>
            <div className="flex items-start justify-between">
              <div><h2 className="font-semibold">{s.name} {s.code && <span className="text-sm text-muted-foreground">#{s.code}</span>}</h2><p className="text-sm text-muted-foreground">{s.address ?? "Sem endereço"}</p></div>
              <label className="flex items-center gap-2 text-sm"><Switch checked={s.active} onCheckedChange={(v) => toggle(s.id, v)} /> Ativa</label>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {regs.data?.filter((r) => r.store_id === s.id).map((r) => <span key={r.id} className="rounded-md bg-secondary px-2 py-1 text-xs">{r.name}</span>)}
              <Button size="sm" variant="outline" onClick={() => addRegister(s.id)}><Plus /> Caixa</Button>
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}
