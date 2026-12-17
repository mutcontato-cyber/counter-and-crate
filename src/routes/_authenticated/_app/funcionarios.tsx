import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { History, KeyRound, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { employeesQuery, storesQuery } from "@/lib/queries";
import { ROLE_LABELS, STAFF_ROLES, type AppRole } from "@/lib/roles";
import { dt, errMsg } from "@/lib/format";
import { displayLogin } from "@/lib/login-id";
import { changeEmployeeRole, createEmployee, resetEmployeeAccess } from "@/lib/employees.functions";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { TablePagination, usePagination } from "@/components/app/TablePagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/_app/funcionarios")({
  head: () => ({ meta: [{ title: "Funcionários — MutPDV" }, { name: "description", content: "Cadastro de funcionários e permissões." }, { property: "og:title", content: "Funcionários — MutPDV" }, { property: "og:description", content: "Cadastro de funcionários e permissões." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Funcionarios,
});

function Funcionarios() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const emps = useQuery(employeesQuery(ctx.company_id));
  const stores = useQuery(storesQuery(ctx.company_id));
  const roles = useQuery({
    queryKey: ["roles", ctx.company_id],
    queryFn: async () => (await supabase.from("user_roles").select("user_id, role").eq("company_id", ctx.company_id)).data ?? [],
  });
  const create = useServerFn(createEmployee);
  const changeRole = useServerFn(changeEmployeeRole);
  const resetAccess = useServerFn(resetEmployeeAccess);
  const [resetOf, setResetOf] = useState<{ id: string; name: string } | null>(null);
  const [rf, setRf] = useState({ email: "", phone: "" });
  const [newPass, setNewPass] = useState("");
  async function doReset(ev: React.FormEvent) {
    ev.preventDefault();
    if (!resetOf) return;
    setBusy(true);
    try {
      const r = await resetAccess({ data: { companyId: ctx.company_id, userId: resetOf.id, ...rf } });
      setNewPass(r.password); qc.invalidateQueries({ queryKey: ["employees"] });
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  }
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<{ id: string; name: string } | null>(null);
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "", role: "operador_caixa" as AppRole, storeId: "", internalCode: "", jobTitle: "" });

  const history = useQuery({
    queryKey: ["emp_hist", hist?.id], enabled: !!hist,
    queryFn: async () => {
      if (!hist) return [];
      return (await supabase.from("audit_log").select("*").eq("company_id", ctx.company_id).eq("user_id", hist.id).order("created_at", { ascending: false }).limit(100)).data ?? [];
    },
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const storeId = f.storeId || stores.data?.[0]?.id;
      if (!storeId) throw new Error("Selecione uma loja");
      await create({ data: { companyId: ctx.company_id, ...f, role: f.role as Exclude<AppRole, "proprietario">, storeId } });
      toast.success(`Acesso criado. Entregue o telefone e a senha a ${f.name}.`);
      setOpen(false); setF({ name: "", email: "", phone: "", password: "", role: "operador_caixa", storeId: "", internalCode: "", jobTitle: "" });
      qc.invalidateQueries({ queryKey: ["employees"] }); qc.invalidateQueries({ queryKey: ["roles"] });
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  }
  async function setActive(id: string, active: boolean) {
    const { error } = await supabase.from("employees").update({ active }).eq("id", id);
    if (error) { toast.error(errMsg(error)); return; } qc.invalidateQueries({ queryKey: ["employees"] });
  }
  async function setStore(id: string, store_id: string) {
    const { error } = await supabase.from("employees").update({ store_id }).eq("id", id);
    if (error) { toast.error(errMsg(error)); return; } qc.invalidateQueries({ queryKey: ["employees"] });
  }
  async function onRole(userId: string, role: AppRole) {
    try { await changeRole({ data: { companyId: ctx.company_id, userId, role: role as Exclude<AppRole, "proprietario"> } }); toast.success("Perfil alterado"); qc.invalidateQueries({ queryKey: ["roles"] }); }
    catch (err) { toast.error(errMsg(err)); }
  }
  const roleOf = (uid: string) => roles.data?.find((r) => r.user_id === uid)?.role as AppRole | undefined;
  const pagination = usePagination(emps.data ?? [], 25);
  const historyPagination = usePagination(history.data ?? [], 10);

  return (
    <>
      <PageHeader title="Funcionários" description="Somente o proprietário cria acessos e altera permissões."
        actions={<Button onClick={() => setOpen(true)}><Plus /> Novo funcionário</Button>} />
      <Panel>
        <div className="overflow-x-auto"><Table>
          <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Código</TableHead><TableHead>Perfil</TableHead><TableHead>Loja</TableHead><TableHead>Ativo</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{pagination.pageItems.map((e) => {
            const role = roleOf(e.user_id); const owner = role === "proprietario";
            return (
              <TableRow key={e.id} className={e.active ? "" : "opacity-50"}>
                <TableCell><div className="font-medium">{e.name}</div><div className="text-xs text-muted-foreground">{e.phone ?? displayLogin(e.email)} · {displayLogin(e.email)}{e.job_title ? ` · ${e.job_title}` : ""}</div></TableCell>
                <TableCell className="tabular text-xs">{e.internal_code ?? "—"}</TableCell>
                <TableCell>{owner ? <Badge>Proprietário</Badge> : (
                  <Select value={role ?? ""} onValueChange={(v) => onRole(e.user_id, v as AppRole)}>
                    <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                    <SelectContent>{STAFF_ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent>
                  </Select>)}</TableCell>
                <TableCell>
                  <Select value={e.store_id ?? ""} onValueChange={(v) => setStore(e.id, v)}>
                    <SelectTrigger className="w-40"><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>{stores.data?.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select></TableCell>
                <TableCell>{!owner && <Switch checked={e.active} onCheckedChange={(v) => setActive(e.id, v)} aria-label="Ativo" />}</TableCell>
                <TableCell className="whitespace-nowrap">{!owner && <Button size="sm" variant="ghost" onClick={() => { setResetOf({ id: e.user_id, name: e.name }); setRf({ email: e.email.endsWith("@tel.mutpdv.app") ? "" : e.email, phone: e.phone ?? "" }); setNewPass(""); }}><KeyRound /> Redefinir acesso</Button>}<Button size="sm" variant="ghost" onClick={() => setHist({ id: e.user_id, name: e.name })}><History /> Histórico</Button></TableCell>
              </TableRow>);
          })}</TableBody>
        </Table></div>
        <div className="mt-4"><TablePagination page={pagination.page} pageSize={pagination.pageSize} pageCount={pagination.pageCount} total={pagination.total} onPage={pagination.setPage} onPageSize={pagination.setPageSize} itemLabel="funcionários" /></div>
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo funcionário</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label>Nome *</Label><Input required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Telefone (login) *</Label><Input required placeholder="(11) 99999-8888" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>E-mail (recuperar senha) *</Label><Input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Senha inicial * (mín. 6)</Label><Input required minLength={6} type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Perfil</Label>
              <Select value={f.role} onValueChange={(v) => setF({ ...f, role: v as AppRole })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STAFF_ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1.5"><Label>Loja</Label>
              <Select value={f.storeId || stores.data?.[0]?.id || ""} onValueChange={(v) => setF({ ...f, storeId: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{stores.data?.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1.5"><Label>Identificação interna</Label><Input value={f.internalCode} onChange={(e) => setF({ ...f, internalCode: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Cargo</Label><Input value={f.jobTitle} onChange={(e) => setF({ ...f, jobTitle: e.target.value })} /></div>
            <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={busy}>Criar acesso</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetOf} onOpenChange={(o) => !o && setResetOf(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Redefinir acesso — {resetOf?.name}</DialogTitle></DialogHeader>
          {newPass ? (
            <div className="space-y-3">
              <p className="text-sm">Nova senha temporária. Entregue ao funcionário; ele pode trocá-la depois em “Alterar minha senha”.</p>
              <div className="rounded-lg border bg-muted p-4 text-center font-mono text-2xl tracking-widest select-all">{newPass}</div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => { navigator.clipboard?.writeText(newPass); toast.success("Senha copiada"); }}>Copiar</Button>
                <Button onClick={() => setResetOf(null)}>Concluir</Button>
              </div>
            </div>
          ) : (
            <form onSubmit={doReset} className="space-y-3">
              <p className="text-sm text-muted-foreground">Confira ou atualize o telefone e o e-mail. Uma nova senha aleatória será gerada e a anterior deixa de funcionar.</p>
              <div className="space-y-1.5"><Label htmlFor="rs-phone">Telefone (login)</Label><Input id="rs-phone" required value={rf.phone} onChange={(e) => setRf({ ...rf, phone: e.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="rs-email">E-mail (recuperar senha)</Label><Input id="rs-email" type="email" required value={rf.email} onChange={(e) => setRf({ ...rf, email: e.target.value })} /></div>
              <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setResetOf(null)}>Cancelar</Button><Button type="submit" disabled={busy}>Gerar nova senha</Button></div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!hist} onOpenChange={(o) => !o && setHist(null)}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Atividades — {hist?.name}</DialogTitle></DialogHeader>
          <ul className="divide-y text-sm">{historyPagination.pageItems.map((h) => (
            <li key={h.id} className="flex justify-between gap-2 py-2"><span>{h.action} · {h.entity}</span><span className="text-xs text-muted-foreground">{dt(h.created_at)}</span></li>
          ))}{!history.data?.length && <li className="py-4 text-muted-foreground">Sem atividades registradas.</li>}</ul>
          <div className="mt-4"><TablePagination page={historyPagination.page} pageSize={historyPagination.pageSize} pageCount={historyPagination.pageCount} total={historyPagination.total} onPage={historyPagination.setPage} onPageSize={historyPagination.setPageSize} itemLabel="atividades" /></div>

        </DialogContent>
      </Dialog>
    </>
  );
}
