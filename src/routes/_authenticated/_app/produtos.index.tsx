import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FileUp, Pencil, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { categoriesQuery, productsQuery } from "@/lib/queries";
import { can } from "@/lib/roles";
import { expensesQuery, allocationBaseQuery, financeSettingsQuery } from "@/lib/expense-queries";
import { calculateProductProfit, effectiveTax } from "@/lib/product-profit";
import { brl, errMsg, qty } from "@/lib/format";
import { businessQuery } from "@/lib/business-queries";
import { DEFAULT_BUSINESS } from "@/lib/business";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { TablePagination, usePagination } from "@/components/app/TablePagination";
import { ProductPhoto } from "@/components/app/ProductPhoto";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/_app/produtos/")({
  head: () => ({ meta: [{ title: "Produtos — MutPDV" }, { name: "description", content: "Cadastro de produtos." }, { property: "og:title", content: "Produtos — MutPDV" }, { property: "og:description", content: "Cadastro de produtos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Produtos,
});

function Produtos() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const businessData=useQuery(businessQuery(ctx.company_id));
  const business=businessData.data?.business??DEFAULT_BUSINESS;
  const isOwner = can(ctx.roles, "manage_master");
  const products = useQuery(productsQuery(ctx.company_id));
  const cats = useQuery(categoriesQuery(ctx.company_id));
  const expenses = useQuery({ ...expensesQuery(ctx.company_id), enabled: isOwner });
  const allocation = useQuery({ ...allocationBaseQuery(ctx.company_id), enabled: isOwner });
  const settings = useQuery({ ...financeSettingsQuery(ctx.company_id), enabled: isOwner });
  const monthlyExpenses = (expenses.data ?? []).filter(e => e.active).reduce((s,e) => s + Number(e.monthly_amount), 0);
  const costs = useQuery({
    queryKey: ["costs", ctx.company_id], enabled: isOwner,
    queryFn: async () => {
      const all: { product_id: string; cost: number }[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("product_costs").select("product_id, cost").eq("company_id", ctx.company_id).order("product_id").range(from, from + 999);
        if (error) throw error;
        all.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return new Map(all.map((c) => [c.product_id, Number(c.cost)]));
    },
  });
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (products.data ?? []).filter((p) =>
      (cat === "all" || p.category_id === cat) &&
      (!t || p.description.toLowerCase().includes(t) || p.barcode?.includes(t) || p.internal_code.toLowerCase().includes(t) || p.brand?.toLowerCase().includes(t)));
  }, [products.data, q, cat]);

  const pagination = usePagination(rows, 25);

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
        company_id: ctx.company_id, internal_code: d[0], barcode: d[1], description: d[2], category_id: id(d[3]) ?? null, sale_price: d[4],
        min_stock: d[6], sold_by_weight: d[7], sale_unit: d[7] ? "KG" : "UN", is_demo: true,
      })), { onConflict: "company_id,internal_code" }).select("id, internal_code");
      if (error) throw error;
      await supabase.from("product_costs").upsert((ps ?? []).map((p) => ({ product_id: p.id, company_id: ctx.company_id, cost: demo.find((d) => d[0] === p.internal_code)?.[5] ?? 0 })));
      toast.success("Produtos de demonstração carregados (marcados como DEMO). Registre entradas no Estoque para vendê-los.");
      qc.invalidateQueries({ queryKey: ["products"] }); qc.invalidateQueries({ queryKey: ["costs"] }); qc.invalidateQueries({ queryKey: ["categories"] });
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title={business.labels.catalog} description={`${products.data?.length ?? 0} itens cadastrados · produtos e serviços`}
        actions={isOwner && <>
          <Button asChild variant="outline"><Link to="/custos">Despesas mensais</Link></Button>
          {!products.data?.length && <Button variant="outline" onClick={loadDemo} disabled={busy}><Sparkles /> Carregar produtos de exemplo</Button>}
          <Button asChild variant="outline"><Link to="/produtos/importar"><FileUp /> Importar produtos</Link></Button>
          <Button asChild><Link to="/produtos/novo"><Plus /> Novo item</Link></Button>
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
              {isOwner && <><TableHead className="text-right">Custo compra</TableHead><TableHead className="text-right">Rateio/mês</TableHead><TableHead className="text-right">Custo total/un.</TableHead><TableHead className="text-right">Imposto</TableHead><TableHead className="text-right">Lucro bruto/un.</TableHead><TableHead className="text-right">Preço mínimo</TableHead><TableHead className="text-right">Preço sugerido</TableHead><TableHead className="text-right">Margem bruta</TableHead></>}
              <TableHead className="text-right">Mín.</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {pagination.pageItems.map((p) => {
                const cost = costs.data?.get(p.id);
                const result = calculateProductProfit({ monthlyExpenses, totalWeight: allocation.data?.total ?? 0, active: p.active, units: (allocation.data?.stock.get(p.id) ?? 0) > 0 ? (allocation.data?.stock.get(p.id) ?? null) : null, purchaseCost: cost ?? null, taxPercent: effectiveTax(p.uses_default_tax, settings.data?.defaultTax ?? 0, p.pricing_tax_percent), salePrice: p.sale_price, targetMarginPercent: p.target_margin_percent, sharePercentOverride: allocation.data?.shares.get(p.id) ?? null });
                const ready = expenses.isSuccess && allocation.isSuccess && settings.isSuccess && costs.isSuccess;
                const margin = ready ? result.margin : null;
                return (
                  <TableRow key={p.id} className={p.active ? "" : "opacity-50"}>
                    <TableCell className="tabular text-xs">{p.internal_code}<div className="text-muted-foreground">{p.barcode}</div></TableCell>
                    <TableCell><div className="flex items-center gap-3"><ProductPhoto path={p.photo_path} description={p.description} /><div>{p.description} <Badge variant="outline">{p.item_kind==="service"?"Serviço":"Produto"}</Badge> {p.is_demo && <Badge variant="outline">DEMO</Badge>} {p.sold_by_weight && <Badge variant="secondary">KG</Badge>}
                      <div className="text-xs text-muted-foreground">{p.brand}</div></div></div></TableCell>
                    <TableCell className="hidden md:table-cell">{p.categories?.name ?? "—"}</TableCell>
                    <TableCell className="tabular text-right">{brl(p.sale_price)}</TableCell>
                    {isOwner && <><TableCell className="tabular text-right">{cost != null ? brl(cost) : "—"}</TableCell>
                      <TableCell className="tabular text-right">{ready ? <>{brl(result.monthlyShare)}<div className="text-xs text-muted-foreground">{result.sharePercent.toFixed(1)}%</div></> : '—'}</TableCell>
                      <TableCell className="tabular text-right">{ready && result.totalCost != null ? brl(result.totalCost) : '—'}</TableCell>
                      <TableCell className="tabular text-right">{effectiveTax(p.uses_default_tax, settings.data?.defaultTax ?? 0, p.pricing_tax_percent)}%</TableCell>
                      <TableCell className={`tabular text-right ${result.grossProfit != null && result.grossProfit < 0 ? 'text-destructive' : ''}`}>{ready && result.grossProfit != null ? brl(result.grossProfit) : '—'}</TableCell>
                      <TableCell className="tabular text-right">{ready && result.breakEven != null ? brl(result.breakEven) : '—'}</TableCell>
                      <TableCell className="tabular text-right">{ready && result.suggestedPrice != null ? <>{brl(result.suggestedPrice)}<div className="text-xs text-muted-foreground">{p.target_margin_percent}%</div></> : '—'}</TableCell>
                      <TableCell className={`tabular text-right ${margin != null && margin < 10 ? "text-destructive" : ""}`}>{margin != null ? `${margin.toFixed(1)}%` : "—"}</TableCell></>}
                    <TableCell className="tabular text-right">{qty(p.min_stock)}</TableCell>
                    <TableCell>{isOwner && <Button asChild size="icon" variant="ghost"><Link to="/produtos/$id" params={{ id: p.id }} aria-label={`Editar ${p.description}`}><Pencil /></Link></Button>}</TableCell>
                  </TableRow>
                );
              })}
              {!rows.length && <TableRow><TableCell colSpan={14} className="py-10 text-center text-muted-foreground">Nenhum produto encontrado.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
        <div className="mt-4"><TablePagination page={pagination.page} pageSize={pagination.pageSize} pageCount={pagination.pageCount} total={pagination.total} onPage={pagination.setPage} onPageSize={pagination.setPageSize} itemLabel="produtos" /></div>
      </Panel>

    </>
  );
}
