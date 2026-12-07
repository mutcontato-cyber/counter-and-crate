import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function QuickStoreSetup({ companyId }: { companyId: string }) {
  const { data: stores = [] } = useQuery({
    queryKey: ["stores", companyId, "pdv-setup"],
    queryFn: async () =>
      (await supabase.from("stores").select("id,name").eq("company_id", companyId).eq("active", true).order("created_at")).data ?? [],
  });
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const existing = stores[0];

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!existing && !name.trim()) return;
    setBusy(true);
    let storeId = existing?.id;
    if (!storeId) {
      const { data, error } = await supabase.from("stores").insert({ company_id: companyId, name: name.trim() }).select("id").single();
      if (error) { setBusy(false); toast.error(errMsg(error)); return; }
      storeId = data.id;
    }
    const { error } = await supabase.from("cash_registers").insert({ company_id: companyId, store_id: storeId, name: "Caixa 01" });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Caixa 01 criado. Agora é só abrir o caixa.");
    setName("");
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["pdv", companyId] }),
      qc.invalidateQueries({ queryKey: ["stores"] }),
      qc.invalidateQueries({ queryKey: ["registers"] }),
    ]);
  }

  return (
    <form onSubmit={create} className="mx-auto mt-6 max-w-md rounded-xl border bg-muted/40 p-4 text-left">
      {existing ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <p className="min-w-0 text-sm">A loja <strong>{existing.name}</strong> ainda não tem caixa.</p>
          <Button type="submit" disabled={busy}>Criar Caixa 01</Button>
        </div>
      ) : (<>
      <p className="mb-3 text-sm font-medium">Crie sua loja agora — o Caixa 01 é criado junto.</p>
      <Label htmlFor="quick-store">Nome da loja</Label>
      <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input id="quick-store" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Loja Centro" />
        <Button type="submit" disabled={busy || !name.trim()}>Criar loja</Button>
      </div>
      </>)}
    </form>
  );
}
