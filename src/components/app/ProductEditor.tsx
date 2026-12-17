import { useEffect, useId, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ImagePlus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { useCompany } from "@/hooks/use-company";
import { can } from "@/lib/roles";
import { businessQuery } from "@/lib/business-queries";
import { productsQuery } from "@/lib/queries";
import { allocationBaseQuery } from "@/lib/expense-queries";
import { PRODUCT_UNITS, isWeightUnit } from "@/lib/product-units";
import { brl } from "@/lib/format";
import { DEFAULT_BUSINESS } from "@/lib/business";
import { errMsg } from "@/lib/format";
import { digitsOnly } from "@/lib/input-masks";
import { PageHeader } from "@/components/app/AppShell";
import { ProductPhoto } from "@/components/app/ProductPhoto";
import { NcmAutocomplete } from "@/components/app/NcmAutocomplete";
import { TaxClassificationPicker } from "@/components/app/TaxClassificationPicker";
import { parseTaxRate } from "@/lib/tax-classification";
import { ProductProfit } from "@/components/app/ProductProfit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Form = {
  item_kind: "product" | "service";
  internal_code: string;
  barcode: string;
  description: string;
  brand: string;
  category_id: string;
  subcategory: string;
  supplier_id: string;
  purchase_unit: string;
  sale_unit: string;
  conversion_factor: string;
  sale_price: string;
  min_stock: string;
  sold_by_weight: boolean;
  active: boolean;
  cost: string;
  newCategory: string;
  ncm: string;
  cest: string;
  cbs: string;
  ibs: string;
  is_tax: string;
  ibs_cbs_cst: string;
  ibs_cbs_classification: string;
  is_cst: string;
  is_classification: string;
  cbs_rate: string;
  ibs_rate: string;
  is_rate: string;
  pricing_tax_percent: string;
  expected_monthly_units: string;
  target_margin_percent: string;
  uses_default_tax: boolean;
  expense_share_percent: string;
};
const empty: Form = {
  item_kind: "product",
  internal_code: "",
  barcode: "",
  description: "",
  brand: "",
  category_id: "",
  subcategory: "",
  supplier_id: "",
  purchase_unit: "UN",
  sale_unit: "UN",
  conversion_factor: "1",
  sale_price: "",
  min_stock: "0",
  sold_by_weight: false,
  active: true,
  cost: "",
  newCategory: "",
  ncm: "",
  cest: "",
  cbs: "",
  ibs: "",
  is_tax: "",
  ibs_cbs_cst: "",
  ibs_cbs_classification: "",
  is_cst: "",
  is_classification: "",
  cbs_rate: "",
  ibs_rate: "",
  is_rate: "",
  pricing_tax_percent: "0",
  expected_monthly_units: "",
  target_margin_percent: "",
  uses_default_tax: true,
  expense_share_percent: "",
};

function parseMoney(value: string): number {
  const normalized = value.includes(",") ? value.replace(/\./g, "").replace(",", ".") : value;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ProductEditor({
  product,
  categories,
  suppliers,
  cost,
}: {
  product?: Tables<"products">;
  categories: Tables<"categories">[];
  suppliers: Tables<"suppliers">[];
  cost?: number | undefined;
}) {
  const ctx = useCompany();
  const qc = useQueryClient();
  const businessData = useQuery(businessQuery(ctx.company_id));
  const existingProducts = useQuery({ ...productsQuery(ctx.company_id), enabled: !product });
  const allocationBase = useQuery(allocationBaseQuery(ctx.company_id));
  const [shareLoaded, setShareLoaded] = useState(false);
  useEffect(() => {
    if (shareLoaded || !allocationBase.data) return;
    setShareLoaded(true);
    if (!product) return;
    const manual = allocationBase.data.manualShares.get(product.id);
    if (manual != null)
      setForm((f) => ({ ...f, expense_share_percent: String(manual).replace(".", ",") }));
  }, [allocationBase.data, product, shareLoaded]);
  const nextCode = (() => {
    const codes = (existingProducts.data ?? [])
      .map((item) => Number(item.internal_code))
      .filter((code) => Number.isInteger(code) && code > 0);
    return codes.length ? String(Math.max(...codes) + 1) : "1";
  })();
  const business = businessData.data?.business ?? DEFAULT_BUSINESS;
  const navigate = useNavigate();
  const cats = { data: categories };
  const sups = { data: suppliers };
  const [form, setForm] = useState<Form>(() =>
    product
      ? {
          ...empty,
          item_kind: product.item_kind as "product" | "service",
          internal_code: product.internal_code,
          barcode: product.barcode ?? "",
          description: product.description,
          brand: product.brand ?? "",
          category_id: product.category_id ?? "",
          subcategory: product.subcategory ?? "",
          supplier_id: product.supplier_id ?? "",
          purchase_unit: product.purchase_unit,
          sale_unit: product.sale_unit,
          conversion_factor: String(product.conversion_factor),
          sale_price: String(product.sale_price),
          min_stock: String(product.min_stock),
          sold_by_weight: product.sold_by_weight,
          active: product.active,
          cost: cost == null ? "" : String(cost),
          ncm: product.ncm ?? "",
          cest: product.cest ?? "",
          cbs: product.cbs ?? "",
          ibs: product.ibs ?? "",
          is_tax: product.is_tax ?? "",
          ibs_cbs_cst: product.ibs_cbs_cst ?? "",
          ibs_cbs_classification: product.ibs_cbs_classification ?? "",
          is_cst: product.is_cst ?? "",
          is_classification: product.is_classification ?? "",
          cbs_rate: product.cbs_rate == null ? "" : String(product.cbs_rate),
          ibs_rate: product.ibs_rate == null ? "" : String(product.ibs_rate),
          is_rate: product.is_rate == null ? "" : String(product.is_rate),
          pricing_tax_percent: String(product.pricing_tax_percent),
          expected_monthly_units:
            product.expected_monthly_units == null ? "" : String(product.expected_monthly_units),
          target_margin_percent:
            product.target_margin_percent == null ? "" : String(product.target_margin_percent),
          uses_default_tax: product.uses_default_tax,
        }
      : { ...empty },
  );
  useEffect(() => {
    if (!product && businessData.data && !business.features.products && business.features.services)
      setForm((f) => ({ ...f, item_kind: "service", sale_unit: "SERV", purchase_unit: "SERV" }));
  }, [product, businessData.data]);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>();
  const [removePhoto, setRemovePhoto] = useState(false);
  const photoId = useId();
  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (!can(ctx.roles, "manage_master"))
    return (
      <>
        <PageHeader title="Produto" />
        <p className="text-muted-foreground">
          Somente o proprietário pode cadastrar ou alterar produtos.
        </p>
        <Button className="mt-4" variant="outline" onClick={() => navigate({ to: "/produtos" })}>
          <ArrowLeft /> Voltar
        </Button>
      </>
    );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!can(ctx.roles, "manage_master")) return;
    if (form.expense_share_percent.trim()) {
      const mine = parseMoney(form.expense_share_percent);
      const others = [...(allocationBase.data?.manualShares ?? new Map())]
        .filter(([id]) => id !== product?.id)
        .reduce((sum, [, percent]) => sum + percent, 0);
      if (mine < 0 || mine > 100 || others + mine > 100.0001) {
        toast.error(
          `Os percentuais manuais de rateio somariam ${(others + mine).toFixed(1).replace(".", ",")}%, acima de 100%. Reduza o percentual deste produto (os demais já têm ${others.toFixed(1).replace(".", ",")}%).`,
        );
        return;
      }
    }
    setBusy(true);
    let uploaded: string | null = null;
    let productSaved = false;
    try {
      let category_id = form.category_id || null;
      if (form.newCategory.trim()) {
        const { data, error } = await supabase
          .from("categories")
          .insert({ company_id: ctx.company_id, name: form.newCategory.trim() })
          .select("id")
          .single();
        if (error) throw error;
        category_id = data.id;
      }
      const id = product?.id ?? crypto.randomUUID();
      let photo_path = removePhoto ? null : (product?.photo_path ?? null);
      if (file) {
        const extension =
          file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        uploaded = `${ctx.company_id}/${id}/${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage
          .from("product-photos")
          .upload(uploaded, file, { contentType: file.type });
        if (error) throw error;
        photo_path = uploaded;
      }
      const row = {
        item_kind: form.item_kind,
        company_id: ctx.company_id,
        internal_code: form.internal_code.trim(),
        barcode: form.barcode.trim() || null,
        description: form.description.trim(),
        brand: form.brand.trim() || null,
        category_id,
        subcategory: form.subcategory.trim() || null,
        supplier_id: form.supplier_id || null,
        purchase_unit: form.purchase_unit,
        sale_unit: form.sale_unit,
        conversion_factor: Number(form.conversion_factor),
        sale_price: parseMoney(form.sale_price),
        min_stock: Number(form.min_stock.replace(",", ".")),
        sold_by_weight: form.sold_by_weight,
        active: form.active,
        ncm: form.ncm || null,
        cest: form.cest || null,
        cbs: form.cbs.trim() || null,
        ibs: form.ibs.trim() || null,
        is_tax: form.is_tax.trim() || null,
        photo_path,
        ibs_cbs_cst: form.ibs_cbs_cst || null,
        ibs_cbs_classification: form.ibs_cbs_classification || null,
        is_cst: form.is_cst || null,
        is_classification: form.is_classification.trim() || null,
        cbs_rate: parseTaxRate(form.cbs_rate),
        ibs_rate: parseTaxRate(form.ibs_rate),
        is_rate: parseTaxRate(form.is_rate),
        pricing_tax_percent: parseTaxRate(form.pricing_tax_percent) ?? 0,
        expected_monthly_units: form.expected_monthly_units
          ? Number(form.expected_monthly_units)
          : null,
        uses_default_tax: form.uses_default_tax,
        target_margin_percent: form.target_margin_percent.trim()
          ? parseTaxRate(form.target_margin_percent)
          : null,
      };
      const { error } = product
        ? await supabase.from("products").update(row).eq("id", id).eq("company_id", ctx.company_id)
        : await supabase.from("products").insert({ ...row, id });
      if (error) throw error;
      productSaved = true;
      if (form.cost !== "") {
        const { error } = await supabase
          .from("product_costs")
          .upsert({
            product_id: id,
            company_id: ctx.company_id,
            cost: parseMoney(form.cost),
            updated_at: new Date().toISOString(),
          });
        if (error) {
          toast.error(`Produto salvo, mas o custo não foi salvo: ${errMsg(error)}`);
          await qc.invalidateQueries({ queryKey: ["products"] });
          await qc.invalidateQueries({ queryKey: ["product", id] });
          navigate({ to: "/produtos/$id", params: { id } });
          return;
        }
      }
      // Percentual manual de rateio dos custos fixos (vazio = automático).
      try {
        const profile = businessData.data?.profile;
        const overrides =
          profile?.feature_overrides && typeof profile.feature_overrides === "object"
            ? { ...(profile.feature_overrides as Record<string, unknown>) }
            : {};
        const shares =
          overrides["expense_shares"] &&
          typeof overrides["expense_shares"] === "object" &&
          !Array.isArray(overrides["expense_shares"])
            ? { ...(overrides["expense_shares"] as Record<string, unknown>) }
            : {};
        const shareValue = form.expense_share_percent.trim()
          ? parseMoney(form.expense_share_percent)
          : null;
        if (shareValue == null) delete shares[id];
        else shares[id] = Math.min(100, Math.max(0, shareValue));
        overrides["expense_shares"] = shares;
        const { error: shareError } = await supabase
          .from("company_business_profiles")
          .upsert({
            company_id: ctx.company_id,
            segment_id: profile?.segment_id ?? "mercadinho",
            custom_name: profile?.custom_name ?? null,
            feature_overrides: overrides as NonNullable<Json>,
            label_overrides: profile?.label_overrides ?? {},
          });
        if (shareError) throw shareError;
      } catch (shareError) {
        toast.error(
          `Produto salvo, mas o percentual de rateio não foi salvo: ${errMsg(shareError)}`,
        );
      }
      if (product?.photo_path && product.photo_path !== photo_path)
        await supabase.storage.from("product-photos").remove([product.photo_path]);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["products"] }),
        qc.invalidateQueries({ queryKey: ["active-product-count"] }),
        qc.invalidateQueries({ queryKey: ["allocation-base"] }),
        qc.invalidateQueries({ queryKey: ["product", id] }),
        qc.invalidateQueries({ queryKey: ["costs"] }),
        qc.invalidateQueries({ queryKey: ["product-cost", id] }),
        qc.invalidateQueries({ queryKey: ["categories"] }),
      ]);
      toast.success("Item salvo");
      navigate({ to: "/produtos" });
    } catch (error) {
      if (uploaded && !productSaved)
        await supabase.storage.from("product-photos").remove([uploaded]);
      const message = errMsg(error);
      toast.error(
        message.includes("duplicate")
          ? "Código interno ou código de barras já cadastrado"
          : message,
      );
    } finally {
      setBusy(false);
    }
  }
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <>
      <PageHeader
        title={product ? "Editar item do catálogo" : "Novo item do catálogo"}
        description={
          product
            ? "Altere os dados, confira o lucro por venda e salve."
            : "Preencha a identificação, confira o lucro por venda e salve. Só código, descrição e preço são obrigatórios."
        }
        actions={
          <Button variant="outline" disabled={busy} onClick={() => navigate({ to: "/produtos" })}>
            <ArrowLeft /> Produtos
          </Button>
        }
      />
      <form onSubmit={save} className="space-y-8">
        <fieldset disabled={busy} className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_256px]">
          <section className="min-w-0 rounded-xl border p-5">
            <h2 className="mb-5 flex items-center gap-2.5 text-lg font-semibold">
              <StepBadge>1</StepBadge> Identificação
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <F label="Tipo de item">
                <select
                  aria-label="Tipo de item"
                  className="h-10 w-full rounded-md border bg-background px-3"
                  value={form.item_kind}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      item_kind: e.target.value as "product" | "service",
                      sale_unit: e.target.value === "service" ? "SERV" : "UN",
                      purchase_unit: e.target.value === "service" ? "SERV" : "UN",
                    }))
                  }
                >
                  <option value="product">Produto / peça / material</option>
                  <option value="service">Serviço / procedimento / mão de obra</option>
                </select>
              </F>
              <F label="Código interno *">
                <div className="flex gap-2">
                  <Input aria-label="Código interno" required value={form.internal_code} onChange={set("internal_code")} placeholder="Ex.: 1173" />
                  {!product && (
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => setForm((f) => ({ ...f, internal_code: nextCode }))}
                    >
                      Usar {nextCode}
                    </Button>
                  )}
                </div>
              </F>
              {form.item_kind === "product" && business.features.barcode && (
                <F label="Código de barras">
                  <Input value={form.barcode} onChange={set("barcode")} inputMode="numeric" placeholder="Passe o leitor ou digite os números" />
                </F>
              )}
              <F label="Descrição *" wide>
                <Input aria-label="Descrição do item" required value={form.description} onChange={set("description")} placeholder="Ex.: ARROZ CRISTAL 5KG" />
              </F>
              <F label="Marca">
                <Input value={form.brand} onChange={set("brand")} />
              </F>
              <F label="Fornecedor">
                <Select
                  value={form.supplier_id || "none"}
                  onValueChange={(v) => setForm({ ...form, supplier_id: v === "none" ? "" : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {sups.data?.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </F>
              <F label="Categoria">
                <Select
                  value={form.category_id || "none"}
                  onValueChange={(v) => setForm({ ...form, category_id: v === "none" ? "" : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {cats.data?.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </F>
              <F label="ou nova categoria">
                <Input value={form.newCategory} onChange={set("newCategory")} />
              </F>
              <F label="Subcategoria">
                <Input value={form.subcategory} onChange={set("subcategory")} />
              </F>
              <F label="Unidade de compra">
                <UnitSelect
                  ariaLabel="Unidade de compra"
                  value={form.purchase_unit}
                  onChange={(unit) => setForm((f) => ({ ...f, purchase_unit: unit }))}
                />
              </F>
              <F label="Unidade de venda">
                <UnitSelect
                  ariaLabel="Unidade de venda"
                  value={form.sale_unit}
                  onChange={(unit) =>
                    setForm((f) => ({
                      ...f,
                      sale_unit: unit,
                      sold_by_weight: isWeightUnit(unit),
                    }))
                  }
                />
              </F>
              <F label="Fator de conversão">
                <Input
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  value={form.conversion_factor}
                  onChange={set("conversion_factor")}
                />
                <p className="text-xs text-muted-foreground">
                  {form.purchase_unit === form.sale_unit
                    ? `Compra e venda em ${form.sale_unit}: fator 1.`
                    : `Quantas ${form.sale_unit} vêm em 1 ${form.purchase_unit}. Ex.: caixa com 12 unidades = 12.`}
                </p>
              </F>
              {form.item_kind === "product" && (
                <F label="Estoque mínimo">
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    value={form.min_stock}
                    onChange={set("min_stock")}
                  />
                </F>
              )}
              <div className="space-y-3 sm:col-span-2">
                <div className="flex flex-wrap items-center gap-6">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={form.sold_by_weight}
                      onCheckedChange={(v) =>
                        setForm((f) => ({
                          ...f,
                          sold_by_weight: v,
                          sale_unit: v ? "KG" : isWeightUnit(f.sale_unit) ? "UN" : f.sale_unit,
                          purchase_unit: v && f.purchase_unit === "UN" ? "KG" : f.purchase_unit,
                        }))
                      }
                    />{" "}
                    {form.item_kind === "service"
                      ? "Quantidade fracionada (horas / m²)"
                      : "Vendido por peso (KG)"}
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={form.active}
                      onCheckedChange={(v) => setForm({ ...form, active: v })}
                    />{" "}
                    Ativo
                  </label>
                </div>
                {form.sold_by_weight && form.item_kind === "product" && (
                  <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
                    Venda por peso ativada: unidade de venda <strong>KG</strong>, custo e preço
                    passam a ser <strong>por quilo</strong> e no caixa a quantidade é o peso
                    (ex.: 0,350 kg).
                  </p>
                )}
              </div>
            </div>
          </section>
          <section className="min-w-0 rounded-xl border p-5">
            <h2 className="mb-5 text-lg font-semibold">Foto do produto</h2>
            <ProductPhoto
              large
              path={removePhoto ? null : product?.photo_path}
              description={form.description}
              preview={preview}
            />
            <input
              id={photoId}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Foto do produto"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                if (!selected) return;
                if (
                  !["image/jpeg", "image/png", "image/webp"].includes(selected.type) ||
                  selected.size > 5 * 1024 * 1024
                ) {
                  toast.error("Escolha uma imagem JPG, PNG ou WebP de até 5 MB");
                  e.target.value = "";
                  return;
                }
                setFile(selected);
                setRemovePhoto(false);
              }}
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => document.getElementById(photoId)?.click()}
              >
                <ImagePlus />{" "}
                {file || (product?.photo_path && !removePhoto) ? "Trocar foto" : "Adicionar foto"}
              </Button>
              {(file || (product?.photo_path && !removePhoto)) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remover foto"
                  title="Remover foto"
                  onClick={() => {
                    setFile(null);
                    setRemovePhoto(true);
                    const input = document.getElementById(photoId);
                    if (input instanceof HTMLInputElement) input.value = "";
                  }}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          </section>
        </fieldset>
        <fieldset disabled={busy} className="rounded-xl border p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <StepBadge>2</StepBadge>
            <span className="text-sm text-muted-foreground">
              Defina custo e preço vendo o ganho de cada venda
            </span>
          </div>
          <ProductProfit
            productId={product?.id}
            saleUnit={form.sale_unit}
            margin={form.target_margin_percent}
            onMargin={(v) => setForm((f) => ({ ...f, target_margin_percent: v }))}
            cost={form.cost}
            onCost={(v: string) => setForm((f) => ({ ...f, cost: v }))}
            price={form.sale_price}
            onPrice={(v: string) => setForm((f) => ({ ...f, sale_price: v }))}
            active={form.active}
            units={form.expected_monthly_units}
            tax={form.pricing_tax_percent}
            usesDefaultTax={form.uses_default_tax}
            onUsesDefaultTax={(v) => setForm((f) => ({ ...f, uses_default_tax: v }))}
            expenseShare={form.expense_share_percent}
            onExpenseShare={(v) => setForm((f) => ({ ...f, expense_share_percent: v }))}
            onUnits={(v) => setForm((f) => ({ ...f, expected_monthly_units: v }))}
            onTax={(v) => setForm((f) => ({ ...f, pricing_tax_percent: v }))}
          />
        </fieldset>
        <fieldset disabled={busy} className="min-w-0 rounded-xl border p-5">
          <h2 className="mb-1 flex items-center gap-2.5 text-lg font-semibold">
            <StepBadge>3</StepBadge> Dados fiscais
          </h2>
          <p className="mb-5 text-sm text-muted-foreground">
            Necessários para emitir nota. Se ainda não tiver, salve o produto e complete depois.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {form.item_kind === "product" && (
              <>
                <F label="NCM">
                  <NcmAutocomplete
                    value={form.ncm}
                    onChange={(ncm) => setForm((current) => ({ ...current, ncm }))}
                  />
                </F>
                <F label="CEST">
                  <Input
                    inputMode="numeric"
                    maxLength={7}
                    value={form.cest}
                    onChange={(e) => setForm({ ...form, cest: digitsOnly(e.target.value, 7) })}
                  />
                </F>
              </>
            )}
          </div>
          <h3 className="mb-4 mt-6 font-medium">CBS e IBS</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <F label="Classificação tributária (cClassTrib)">
              <TaxClassificationPicker
                value={form.ibs_cbs_classification}
                onChange={(code, cst) =>
                  setForm((current) => ({
                    ...current,
                    ibs_cbs_classification: code,
                    ibs_cbs_cst: cst,
                  }))
                }
              />
            </F>
            <F label="CST CBS/IBS">
              <Input aria-label="CST CBS/IBS" readOnly value={form.ibs_cbs_cst} />
            </F>
            <F label="Alíquota CBS (%)">
              <Input
                aria-label="Alíquota CBS (%)"
                type="number"
                min="0"
                max="100"
                step="0.0001"
                value={form.cbs_rate}
                onChange={set("cbs_rate")}
              />
            </F>
            <F label="Alíquota IBS (%)">
              <Input
                aria-label="Alíquota IBS (%)"
                type="number"
                min="0"
                max="100"
                step="0.0001"
                value={form.ibs_rate}
                onChange={set("ibs_rate")}
              />
            </F>
          </div>
          <h3 className="mb-4 mt-6 font-medium">Imposto Seletivo (IS)</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <F label="CST IS">
              <Input
                aria-label="CST IS"
                inputMode="numeric"
                maxLength={3}
                value={form.is_cst}
                onChange={(e) =>
                  setForm((current) => ({ ...current, is_cst: digitsOnly(e.target.value, 3) }))
                }
              />
            </F>
            <F label="Classificação IS">
              <Input
                aria-label="Classificação IS"
                value={form.is_classification}
                onChange={set("is_classification")}
              />
            </F>
            <F label="Alíquota IS (%)">
              <Input
                aria-label="Alíquota IS (%)"
                type="number"
                min="0"
                max="100"
                step="0.0001"
                value={form.is_rate}
                onChange={set("is_rate")}
              />
            </F>
          </div>
          {(form.cbs || form.ibs || form.is_tax) && (
            <div className="mt-6 border-t pt-4">
              <h3 className="mb-3 text-sm font-medium">Dados fiscais anteriores</h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <F label="CBS anterior">
                  <Input value={form.cbs} onChange={set("cbs")} />
                </F>
                <F label="IBS anterior">
                  <Input value={form.ibs} onChange={set("ibs")} />
                </F>
                <F label="IS anterior">
                  <Input value={form.is_tax} onChange={set("is_tax")} />
                </F>
              </div>
            </div>
          )}
        </fieldset>
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background/95 p-4 shadow-lg backdrop-blur">
          <p className="min-w-0 truncate text-sm text-muted-foreground">
            {form.description.trim() ? (
              <>
                <strong className="font-medium text-foreground">{form.description.trim()}</strong>
                {form.internal_code.trim() && <> · código {form.internal_code.trim()}</>}
                {parseMoney(form.sale_price) > 0 && <> · {brl(parseMoney(form.sale_price))}</>}
              </>
            ) : (
              "Preencha código, descrição e preço para salvar."
            )}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => navigate({ to: "/produtos" })}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              <Save /> {busy ? "Salvando…" : product ? "Salvar alterações" : "Salvar produto"}
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}
function UnitSelect({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (unit: string) => void;
  ariaLabel: string;
}) {
  const known = PRODUCT_UNITS.some((unit) => unit.code === value);
  return (
    <div className="space-y-2">
      <Select value={known ? value : "OUTRA"} onValueChange={(v) => onChange(v === "OUTRA" ? "" : v)}>
        <SelectTrigger aria-label={ariaLabel}>
          <SelectValue placeholder="Selecione a unidade" />
        </SelectTrigger>
        <SelectContent>
          {PRODUCT_UNITS.map((unit) => (
            <SelectItem key={unit.code} value={unit.code}>
              {unit.code} — {unit.label}
            </SelectItem>
          ))}
          <SelectItem value="OUTRA">Outra (digitar)</SelectItem>
        </SelectContent>
      </Select>
      {!known && (
        <Input
          aria-label={`${ariaLabel} personalizada`}
          value={value}
          placeholder="Digite a sigla, ex.: BALDE"
          maxLength={10}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
        />
      )}
    </div>
  );
}
function StepBadge({ children }: { children: ReactNode }) {
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
      {children}
    </span>
  );
}
function F({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  const id = useId();
  return (
    <div className={`min-w-0 space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <Label id={id}>{label}</Label>
      <div aria-labelledby={id}>{children}</div>
    </div>
  );
}
