import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function QuickStoreSetup({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("stores").insert({ company_id: companyId, name: name.trim() });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Loja criada com o Caixa 01. Agora é só abrir o caixa.");
    setName("");
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["pdv", companyId] }),
      qc.invalidateQueries({ queryKey: ["stores"] }),
      qc.invalidateQueries({ queryKey: ["registers"] }),
    ]);
  }

  return (
    <form onSubmit={create} className="mx-auto mt-6 max-w-md rounded-xl border bg-muted/40 p-4 text-left">
      <p className="mb-3 text-sm font-medium">Crie sua loja agora — o Caixa 01 é criado junto.</p>
      <Label htmlFor="quick-store">Nome da loja</Label>
      <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input id="quick-store" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Loja Centro" />
        <Button type="submit" disabled={busy || !name.trim()}>Criar loja</Button>
      </div>
    </form>
  );
}
