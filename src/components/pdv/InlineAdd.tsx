import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { createEmployee } from "@/lib/employees.functions";
import { phoneDigits } from "@/lib/login-id";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Reg = { id: string; store_id: string; name: string };

export function NewRegisterButton({ companyId, registers, onCreated }: { companyId: string; registers: Reg[]; onCreated: (id: string) => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function add() {
    setBusy(true);
    let storeId = registers[0]?.store_id;
    if (!storeId) {
      const { data } = await supabase.from("stores").select("id").eq("company_id", companyId).eq("active", true).order("created_at").limit(1);
      storeId = data?.[0]?.id;
    }
    if (!storeId) { setBusy(false); toast.error("Crie uma loja primeiro."); return; }
    const count = registers.filter((r) => r.store_id === storeId).length;
    const { data, error } = await supabase.from("cash_registers")
      .insert({ company_id: companyId, store_id: storeId, name: `Caixa ${String(count + 1).padStart(2, "0")}` })
      .select("id").single();
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["pdv", companyId] });
    qc.invalidateQueries({ queryKey: ["registers"] });
    onCreated(data.id);
    toast.success("Novo caixa criado.");
  }
  return (
    <Button type="button" variant="outline" className="mt-1 h-10 shrink-0" disabled={busy} onClick={add}>
      <Plus /> Novo caixa
    </Button>
  );
}

export function NewOperatorForm({ companyId, storeId, onCreated, onCancel }: { companyId: string; storeId: string | undefined; onCreated: (userId: string) => void; onCancel: () => void }) {
  const qc = useQueryClient();
  const create = useServerFn(createEmployee);
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "" });
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!storeId) { toast.error("Escolha um caixa primeiro."); return; }
    if (f.name.trim().length < 2 || phoneDigits(f.phone).length < 10 || !f.email.includes("@") || f.password.length < 6) {
      toast.error("Preencha nome, telefone, e-mail e senha com pelo menos 6 caracteres."); return;
    }
    setBusy(true);
    try {
      await create({ data: { companyId, ...f, role: "operador_caixa", storeId } });
      await qc.invalidateQueries({ queryKey: ["pdv", companyId] });
      qc.invalidateQueries({ queryKey: ["employees"] });
      const { data } = await supabase.from("employees").select("user_id").eq("company_id", companyId).eq("phone", phoneDigits(f.phone)).maybeSingle();
      toast.success(`Operador criado. Entregue o telefone e a senha a ${f.name}.`);
      if (data) onCreated(data.user_id);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <div className="mt-2 space-y-2 rounded-lg border bg-muted/40 p-3">
      <p className="text-sm font-medium">Novo operador de caixa</p>
      <div><Label htmlFor="no-name">Nome</Label><Input id="no-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div><Label htmlFor="no-phone">Telefone (login)</Label><Input id="no-phone" placeholder="(11) 99999-8888" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
      <div><Label htmlFor="no-email">E-mail (recuperar senha)</Label><Input id="no-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      <div><Label htmlFor="no-pass">Senha inicial</Label><Input id="no-pass" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button type="button" disabled={busy} onClick={submit}>Criar operador</Button>
      </div>
    </div>
  );
}
