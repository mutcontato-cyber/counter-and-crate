import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { productsQuery, suppliersQuery } from "@/lib/queries";
import { can } from "@/lib/roles";
import { maskDocument, maskPhone, digitsOnly } from "@/lib/input-masks";
import { errMsg } from "@/lib/format";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { TablePagination, usePagination } from "@/components/app/TablePagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/_app/fornecedores")({
  head: () => ({ meta: [{ title: "Fornecedores — MutPDV" }, { name: "description", content: "Cadastro de fornecedores." }, { property: "og:title", content: "Fornecedores — MutPDV" }, { property: "og:description", content: "Cadastro de fornecedores." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Fornecedores,
});

type Form = { id?: string; name: string; cnpj: string; contact_name: string; phone: string; email: string; payment_terms_days: string; active: boolean };
const empty: Form = { name: "", cnpj: "", contact_name: "", phone: "", email: "", payment_terms_days: "0", active: true };

function Fornecedores() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const sups = useQuery(suppliersQuery(ctx.company_id));
  const products = useQuery(productsQuery(ctx.company_id));
  const canCreate = can(ctx.roles, "manage_master") || ctx.roles.includes("comprador");
  const canEdit = can(ctx.roles, "manage_master");
  const [form, setForm] = useState<Form | null>(null);
  const [q, setQ] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!form) return;
    const row = { company_id: ctx.company_id, name: form.name.trim(), cnpj: form.cnpj.trim() || null, contact_name: form.contact_name.trim() || null,
      phone: form.phone.trim() || null, email: form.email.trim() || null, payment_terms_days: Number(form.payment_terms_days) || 0, active: form.active };
    const { error } = form.id ? await supabase.from("suppliers").update(row).eq("id", form.id) : await supabase.from("suppliers").insert(row);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Fornecedor salvo"); setForm(null); qc.invalidateQueries({ queryKey: ["suppliers"] });
  }
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => f && { ...f, [k]: k === "cnpj" ? maskDocument(e.target.value) : k === "phone" ? maskPhone(e.target.value) : e.target.value });
  const rows = (sups.data ?? []).filter((s) => !q || s.name.toLowerCase().includes(q.toLowerCase()) || (digitsOnly(q) && digitsOnly(s.cnpj ?? "").includes(digitsOnly(q))));
  const count = (id: string) => products.data?.filter((p) => p.supplier_id === id).length ?? 0;
  const pagination = usePagination(rows, 25);

  return (
    <>
      <PageHeader title="Fornecedores" actions={canCreate && <Button onClick={() => setForm({ ...empty })}><Plus /> Novo fornecedor</Button>} />
      <Panel>
        <Input placeholder="Buscar por nome, CNPJ ou CPF" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4 max-w-sm" />
        <div className="overflow-x-auto"><Table>
          <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>CNPJ / CPF</TableHead><TableHead className="hidden md:table-cell">Contato</TableHead><TableHead>Prazo</TableHead><TableHead>Produtos</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {pagination.pageItems.map((s) => (
              <TableRow key={s.id} className={s.active ? "" : "opacity-50"}>
                <TableCell className="font-medium">{s.name}</TableCell><TableCell className="tabular text-xs">{s.cnpj ? maskDocument(s.cnpj) : "—"}</TableCell>
                <TableCell className="hidden md:table-cell text-sm">{s.contact_name}<div className="text-xs text-muted-foreground">{s.phone ? maskPhone(s.phone) : ""} {s.email}</div></TableCell>
                <TableCell>{s.payment_terms_days} dias</TableCell><TableCell>{count(s.id)}</TableCell>
                <TableCell>{canEdit && <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => setForm({ id: s.id, name: s.name, cnpj: s.cnpj ?? "", contact_name: s.contact_name ?? "", phone: s.phone ?? "", email: s.email ?? "", payment_terms_days: String(s.payment_terms_days), active: s.active })}><Pencil /></Button>}</TableCell>
              </TableRow>
            ))}
            {!rows.length && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">Nenhum fornecedor cadastrado.</TableCell></TableRow>}
          </TableBody>
        </Table></div>
        <div className="mt-4"><TablePagination page={pagination.page} pageSize={pagination.pageSize} pageCount={pagination.pageCount} total={pagination.total} onPage={pagination.setPage} onPageSize={pagination.setPageSize} itemLabel="fornecedores" /></div>
      </Panel>
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form?.id ? "Editar fornecedor" : "Novo fornecedor"}</DialogTitle></DialogHeader>
          {form && <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label>Nome *</Label><Input required value={form.name} onChange={set("name")} /></div>
            <div className="space-y-1.5"><Label>CNPJ / CPF</Label><Input inputMode="numeric" value={maskDocument(form.cnpj)} onChange={set("cnpj")} /></div>
            <div className="space-y-1.5"><Label>Prazo de pagamento (dias)</Label><Input type="number" min="0" value={form.payment_terms_days} onChange={set("payment_terms_days")} /></div>
            <div className="space-y-1.5"><Label>Contato</Label><Input value={form.contact_name} onChange={set("contact_name")} /></div>
            <div className="space-y-1.5"><Label>Telefone</Label><Input type="tel" value={maskPhone(form.phone)} onChange={set("phone")} /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label>E-mail</Label><Input type="email" value={form.email} onChange={set("email")} /></div>
            {form.id && <label className="flex items-center gap-2 text-sm"><Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} /> Ativo</label>}
            <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => setForm(null)}>Cancelar</Button><Button type="submit">Salvar</Button></div>
          </form>}
        </DialogContent>
      </Dialog>
    </>
  );
}
