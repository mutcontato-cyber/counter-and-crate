import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pencil, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { categoriesQuery, productsQuery, suppliersQuery } from "@/lib/queries";
import { can } from "@/lib/roles";
import { brl, errMsg, qty } from "@/lib/format";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/_app/produtos")({
  head: () => ({ meta: [{ title: "Produtos — Gôndola" }, { name: "description", content: "Cadastro de produtos." }] }),
  component: Produtos,
});

type Form = {
  id?: string; internal_code: string; barcode: string; description: string; brand: string; category_id: string;
  subcategory: string; supplier_id: string; purchase_unit: string; sale_unit: string; conversion_factor: string;
  sale_price: string; min_stock: string; sold_by_weight: boolean; active: boolean; cost: string; newCategory: string;
};
const empty: Form = { internal_code: "", barcode: "", description: "", brand: "", category_id: "", subcategory: "", supplier_id: "",
  purchase_unit: "UN", sale_unit: "UN", conversion_factor: "1", sale_price: "0", min_stock: "0", sold_by_weight: false, active: true, cost: "", newCategory: "" };

function Produtos() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const isOwner = can(ctx.roles, "manage_master");
  const products = useQuery(productsQuery(ctx.company_id));
  const cats = useQuery(categoriesQuery(ctx.company_id));
  const sups = useQuery(suppliersQuery(ctx.company_id));
  const costs = useQuery({
    queryKey: ["costs", ctx.company_id], enabled: isOwner,
    queryFn: async () => {
      const { data } = await supabase.from("product_costs").select("product_id, cost").eq("company_id", ctx.company_id).range(0, 4999);
      return new Map((data ?? []).map((c) => [c.product_id, Number(c.cost)]));
    },
  });
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (products.data ?? []).filter((p) =>
      (cat === "all" || p.category_id === cat) &&
      (!t || p.description.toLowerCase().includes(t) || p.barcode?.includes(t) || p.internal_code.toLowerCase().includes(t) || p.brand?.toLowerCase().includes(t)));
  }, [products.data, q, cat]);

  function edit(p: NonNullable<typeof products.data>[number]) {
    setForm({ id: p.id, internal_code: p.internal_code, barcode: p.barcode ?? "", description: p.description, brand: p.brand ?? "",
      category_id: p.category_id ?? "", subcategory: p.subcategory ?? "", supplier_id: p.supplier_id ?? "", purchase_unit: p.purchase_unit,
      sale_unit: p.sale_unit, conversion_factor: String(p.conversion_factor), sale_price: String(p.sale_price), min_stock: String(p.min_stock),
      sold_by_weight: p.sold_by_weight, active: p.active, cost: costs.data?.has(p.id) ? String(costs.data.get(p.id)) : "", newCategory: "" });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!form) return; setBusy(true);
    try {
      let category_id = form.category_id || null;
      if (form.newCategory.trim()) {
        const { data, error } = await supabase.from("categories").insert({ company_id: ctx.company_id, name: form.newCategory.trim() }).select("id").single();
        if (error) throw error; category_id = data.id;
      }
      const row = {
        company_id: ctx.company_id, internal_code: form.internal_code.trim(), barcode: form.barcode.trim() || null,
        description: form.description.trim(), brand: form.brand.trim() || null, category_id, subcategory: form.subcategory.trim() || null,
        supplier_id: form.supplier_id || null, purchase_unit: form.purchase_unit, sale_unit: form.sale_unit,
        conversion_factor: Number(form.conversion_factor), sale_price: Number(form.sale_price.replace(",", ".")),
        min_stock: Number(form.min_stock.replace(",", ".")), sold_by_weight: form.sold_by_weight, active: form.active,
      };
      let id = form.id;
      if (id) {
        const { error } = await supabase.from("products").update(row).eq("id", id); if (error) throw error;
      } else {
        const { data, error } = await supabase.from("products").insert(row).select("id").single(); if (error) throw error; id = data.id;
      }
      if (form.cost !== "") {
        const { error } = await supabase.from("product_costs").upsert({ product_id: id!, company_id: ctx.company_id, cost: Number(form.cost.replace(",", ".")), updated_at: new Date().toISOString() });
        if (error) throw error;
      }
      toast.success("Produto salvo");
      setForm(null);
      qc.invalidateQueries({ queryKey: ["products"] }); qc.invalidateQueries({ queryKey: ["costs"] }); qc.invalidateQueries({ queryKey: ["categories"] });
    } catch (err) {
      const m = errMsg(err);
      toast.error(m.includes("duplicate") ? "Código interno ou código de barras já cadastrado" : m);
    } finally { setBusy(false); }
  }

  async function loadDemo() {
    setBusy(true);
    try {
      const { data: c } = await supabase.from("categories").upsert([{ company_id: ctx.company_id, name: "DEMO Mercearia" }, { company_id: ctx.company_id, name: "DEMO Hortifruti" }, { company_id: ctx.company_id, name: "DEMO Bebidas" }], { onConflict: "company_id,name" }).select("id, name");
      const id = (n: string) => c?.find((x) => x.name === n)?.id;
      const demo = [
        ["D001", "7890000000017", "[DEMO] Arroz branco 5kg", "DEMO Mercearia", 27.9, 19.5, 10, false],
        ["D002", "7890000000024", "[DEMO] Feijão carioca 1kg", "DEMO Mercearia", 8.49, 5.9, 20, false],
        ["D003", "7890000000031", "[DEMO] Açúcar refinado 1kg", "DEMO Mercearia", 4.99, 3.4, 20, false],
        ["D004", "7890000000048", "[DEMO] Óleo de soja 900ml", "DEMO Mercearia", 7.29, 5.1, 15, false],
        ["D005", "7890000000055", "[DEMO] Café torrado 500g", "DEMO Mercearia", 18.9, 13.2, 10, false],
        ["D006", "2000000000015", "[DEMO] Banana prata (kg)", "DEMO Hortifruti", 6.99, 3.8, 5, true],
        ["D007", "2000000000022", "[DEMO] Tomate (kg)", "DEMO Hortifruti", 8.49, 4.9, 5, true],
        ["D008", "7890000000062", "[DEMO] Refrigerante cola 2L", "DEMO Bebidas", 9.99, 6.5, 24, false],
        ["D009", "7890000000079", "[DEMO] Água mineral 500ml", "DEMO Bebidas", 1.99, 0.9, 48, false],
        ["D010", "7890000000086", "[DEMO] Leite integral 1L", "DEMO Mercearia", 5.49, 3.9, 24, false],
      ] as const;
      const { data: ps, error } = await supabase.from("products").upsert(demo.map((d) => ({
        company_id: ctx.company_id, internal_code: d[0], barcode: d[1], description: d[2], category_id: id(d[3]), sale_price: d[4],
        min_stock: d[6], sold_by_weight: d[7], sale_unit: d[7] ? "KG" : "UN", is_demo: true,
      })), { onConflict: "company_id,internal_code" }).select("id, internal_code");
      if (error) throw error;
      await supabase.from("product_costs").upsert((ps ?? []).map((p) => ({ product_id: p.id, company_id: ctx.company_id, cost: demo.find((d) => d[0] === p.internal_code)![5] })));
      toast.success("Produtos de demonstração carregados (marcados como DEMO). Registre entradas no Estoque para vendê-los.");
      qc.invalidateQueries({ queryKey: ["products"] }); qc.invalidateQueries({ queryKey: ["costs"] }); qc.invalidateQueries({ queryKey: ["categories"] });
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => f && { ...f, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Produtos" description={`${products.data?.length ?? 0} produtos cadastrados`}
        actions={isOwner && <>
          {!products.data?.length && <Button variant="outline" onClick={loadDemo} disabled={busy}><Sparkles /> Carregar produtos de exemplo</Button>}
          <Button onClick={() => setForm({ ...empty })}><Plus /> Novo produto</Button>
        </>} />
      {!isOwner && <p className="mb-4 rounded-lg bg-muted p-3 text-sm text-muted-foreground">Somente o proprietário pode cadastrar ou alterar produtos e preços.</p>}
      <Panel>
        <div className="mb-4 flex flex-wrap gap-2">
          <Input placeholder="Buscar por descrição, código ou marca" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
          <Select value={cat} onValueChange={setCat}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas categorias</SelectItem>{cats.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Código</TableHead><TableHead>Descrição</TableHead><TableHead className="hidden md:table-cell">Categoria</TableHead>
              <TableHead className="text-right">Preço</TableHead>
              {isOwner && <><TableHead className="text-right">Custo</TableHead><TableHead className="text-right">Margem</TableHead></>}
              <TableHead className="text-right">Mín.</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {rows.map((p) => {
                const cost = costs.data?.get(p.id);
                const margin = cost != null && p.sale_price > 0 ? ((p.sale_price - cost) / p.sale_price) * 100 : null;
                return (
                  <TableRow key={p.id} className={p.active ? "" : "opacity-50"}>
                    <TableCell className="tabular text-xs">{p.internal_code}<div className="text-muted-foreground">{p.barcode}</div></TableCell>
                    <TableCell>{p.description} {p.is_demo && <Badge variant="outline">DEMO</Badge>} {p.sold_by_weight && <Badge variant="secondary">KG</Badge>}
                      <div className="text-xs text-muted-foreground">{p.brand}</div></TableCell>
                    <TableCell className="hidden md:table-cell">{p.categories?.name ?? "—"}</TableCell>
                    <TableCell className="tabular text-right">{brl(p.sale_price)}</TableCell>
                    {isOwner && <><TableCell className="tabular text-right">{cost != null ? brl(cost) : "—"}</TableCell>
                      <TableCell className={`tabular text-right ${margin != null && margin < 10 ? "text-destructive" : ""}`}>{margin != null ? `${margin.toFixed(1)}%` : "—"}</TableCell></>}
                    <TableCell className="tabular text-right">{qty(p.min_stock)}</TableCell>
                    <TableCell>{isOwner && <Button size="icon" variant="ghost" onClick={() => edit(p)} aria-label="Editar"><Pencil /></Button>}</TableCell>
                  </TableRow>
                );
              })}
              {!rows.length && <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">Nenhum produto encontrado.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      </Panel>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>{form?.id ? "Editar produto" : "Novo produto"}</DialogTitle></DialogHeader>
          {form && (
            <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
              <F label="Código interno *"><Input required value={form.internal_code} onChange={set("internal_code")} /></F>
              <F label="Código de barras"><Input value={form.barcode} onChange={set("barcode")} inputMode="numeric" /></F>
              <F label="Descrição *" wide><Input required value={form.description} onChange={set("description")} /></F>
              <F label="Marca"><Input value={form.brand} onChange={set("brand")} /></F>
              <F label="Fornecedor">
                <Select value={form.supplier_id || "none"} onValueChange={(v) => setForm({ ...form, supplier_id: v === "none" ? "" : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">—</SelectItem>{sups.data?.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                </Select></F>
              <F label="Categoria">
                <Select value={form.category_id || "none"} onValueChange={(v) => setForm({ ...form, category_id: v === "none" ? "" : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">—</SelectItem>{cats.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select></F>
              <F label="ou nova categoria"><Input value={form.newCategory} onChange={set("newCategory")} /></F>
              <F label="Subcategoria"><Input value={form.subcategory} onChange={set("subcategory")} /></F>
              <F label="Unidade de compra"><Input value={form.purchase_unit} onChange={set("purchase_unit")} /></F>
              <F label="Unidade de venda"><Input value={form.sale_unit} onChange={set("sale_unit")} /></F>
              <F label="Fator de conversão"><Input type="number" step="0.0001" min="0.0001" value={form.conversion_factor} onChange={set("conversion_factor")} /></F>
              <F label="Custo (R$)"><Input type="number" step="0.0001" min="0" value={form.cost} onChange={set("cost")} /></F>
              <F label="Preço de venda (R$) *"><Input required type="number" step="0.01" min="0" value={form.sale_price} onChange={set("sale_price")} /></F>
              <F label="Estoque mínimo"><Input type="number" step="0.001" min="0" value={form.min_stock} onChange={set("min_stock")} /></F>
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 text-sm"><Switch checked={form.sold_by_weight} onCheckedChange={(v) => setForm({ ...form, sold_by_weight: v })} /> Vendido por peso</label>
                <label className="flex items-center gap-2 text-sm"><Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} /> Ativo</label>
              </div>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
                <Button type="submit" disabled={busy}>Salvar</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
function F({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <div className={`space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}><Label>{label}</Label>{children}</div>;
}
