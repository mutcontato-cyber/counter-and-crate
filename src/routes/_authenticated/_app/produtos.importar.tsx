import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { productsQuery } from "@/lib/queries";
import { can } from "@/lib/roles";
import { brl, errMsg, qty } from "@/lib/format";
import {
  PRODUCT_IMPORT_TEMPLATE,
  parseProductCsv,
  parseProductPdfItems,
  parseProductTable,
  type PdfTextItem,
  type ProductImportResult,
} from "@/lib/product-import";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { StoreSelect } from "@/components/app/StoreSelect";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/_app/produtos/importar")({
  head: () => ({
    meta: [
      { title: "Importar produtos — MutPDV" },
      { name: "description", content: "Importe sua base de produtos de PDF, planilha ou CSV." },
    ],
  }),
  component: ImportProducts,
});

async function readProductFile(file: File): Promise<ProductImportResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
      .promise;
    const items: PdfTextItem[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if ("str" in item) {
          items.push({
            text: item.str,
            x: item.transform[4],
            y: item.transform[5],
            page: pageNumber,
          });
        }
      }
    }
    return parseProductPdfItems(items);
  }
  if (name.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    const rows = await readSheet(file);
    return parseProductTable(rows as unknown[][]);
  }
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    return parseProductCsv(await file.text());
  }
  throw new Error("Formato não aceito. Envie um arquivo PDF, XLSX ou CSV.");
}

function ImportProducts() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const isOwner = can(ctx.roles, "manage_master");
  const existing = useQuery(productsQuery(ctx.company_id));
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState<ProductImportResult | null>(null);
  const [importStock, setImportStock] = useState(true);
  const [store, setStore] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const summary = useMemo(() => {
    if (!result) return null;
    const existingCodes = new Set((existing.data ?? []).map((p) => p.internal_code));
    const updates = result.products.filter((p) => existingCodes.has(p.internalCode)).length;
    return {
      total: result.products.length,
      updates,
      news: result.products.length - updates,
      withStock: result.products.filter((p) => (p.stock ?? 0) > 0).length,
      stockUnits: result.products.reduce((sum, p) => sum + (p.stock ?? 0), 0),
    };
  }, [result, existing.data]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setReading(true);
    setDone(null);
    setResult(null);
    setFileName(file.name);
    try {
      const parsed = await readProductFile(file);
      setResult(parsed);
      if (!parsed.products.length) {
        toast.error(parsed.errors[0] ?? "Nenhum produto encontrado neste arquivo.");
      }
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setReading(false);
    }
  }

  function downloadTemplate() {
    const blob = new Blob(["﻿" + PRODUCT_IMPORT_TEMPLATE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-importacao-produtos.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function confirmImport() {
    if (!result?.products.length) return;
    setImporting(true);
    try {
      const products = result.products;
      const existingByBarcode = new Map(
        (existing.data ?? []).filter((p) => p.barcode).map((p) => [p.barcode as string, p]),
      );

      const categoryNames = [
        ...new Set(products.map((p) => p.category).filter((name): name is string => !!name)),
      ];
      const categoryIds = new Map<string, string>();
      if (categoryNames.length) {
        const { data, error } = await supabase
          .from("categories")
          .upsert(
            categoryNames.map((name) => ({ company_id: ctx.company_id, name })),
            { onConflict: "company_id,name" },
          )
          .select("id, name");
        if (error) throw error;
        for (const category of data ?? []) categoryIds.set(category.name, category.id);
      }

      let imported = 0;
      let costs = 0;
      let stockEntries = 0;
      const batchSize = 200;
      for (let start = 0; start < products.length; start += batchSize) {
        const batch = products.slice(start, start + batchSize);
        setProgress(
          `Importando produtos ${Math.min(start + batch.length, products.length)} de ${products.length}…`,
        );
        const { data: saved, error } = await supabase
          .from("products")
          .upsert(
            batch.map((product) => ({
              company_id: ctx.company_id,
              internal_code: product.internalCode,
              description: product.description,
              barcode:
                product.barcode &&
                existingByBarcode.has(product.barcode) &&
                existingByBarcode.get(product.barcode)?.internal_code !== product.internalCode
                  ? null
                  : product.barcode,
              brand: product.brand,
              category_id: product.category ? (categoryIds.get(product.category) ?? null) : null,
              sale_price: product.salePrice,
              active: product.active,
              sold_by_weight: product.soldByWeight,
              sale_unit: product.soldByWeight ? "KG" : "UN",
              purchase_unit: product.soldByWeight ? "KG" : "UN",
              is_demo: false,
            })),
            { onConflict: "company_id,internal_code" },
          )
          .select("id, internal_code");
        if (error) throw error;
        imported += saved?.length ?? 0;
        const idByCode = new Map((saved ?? []).map((p) => [p.internal_code, p.id]));

        const costRows = batch
          .filter((p) => p.cost != null && p.cost > 0 && idByCode.has(p.internalCode))
          .map((p) => ({
            product_id: idByCode.get(p.internalCode) as string,
            company_id: ctx.company_id,
            cost: p.cost as number,
            updated_at: new Date().toISOString(),
          }));
        if (costRows.length) {
          const { error: costError } = await supabase.from("product_costs").upsert(costRows);
          if (costError) throw costError;
          costs += costRows.length;
        }

        if (importStock && store) {
          const withStock = batch.filter(
            (p) => (p.stock ?? 0) > 0 && idByCode.has(p.internalCode),
          );
          if (withStock.length) {
            const ids = withStock.map((p) => idByCode.get(p.internalCode) as string);
            const { data: levels } = await supabase
              .from("stock_levels")
              .select("product_id, quantity")
              .eq("store_id", store)
              .in("product_id", ids);
            const levelByProduct = new Map(
              (levels ?? []).map((level) => [level.product_id, Number(level.quantity)]),
            );
            // Só entra estoque onde o saldo ainda é zero: nunca apaga saldo movimentado.
            const entries = withStock.filter(
              (p) => (levelByProduct.get(idByCode.get(p.internalCode) as string) ?? 0) === 0,
            );
            if (entries.length) {
              const { error: levelError } = await supabase.from("stock_levels").upsert(
                entries.map((p) => ({
                  company_id: ctx.company_id,
                  store_id: store,
                  product_id: idByCode.get(p.internalCode) as string,
                  quantity: p.stock as number,
                  updated_at: new Date().toISOString(),
                })),
                { onConflict: "store_id,product_id" },
              );
              if (levelError) throw levelError;
              const { data: auth } = await supabase.auth.getUser();
              if (auth.user) {
                const { error: movementError } = await supabase.from("stock_movements").insert(
                  entries.map((p) => ({
                    company_id: ctx.company_id,
                    store_id: store,
                    product_id: idByCode.get(p.internalCode) as string,
                    type: "entrada" as const,
                    quantity: p.stock as number,
                    balance_after: p.stock as number,
                    reason: "Estoque inicial da importação de produtos",
                    created_by: auth.user.id,
                  })),
                );
                if (movementError) throw movementError;
              }
              stockEntries += entries.length;
            }
          }
        }
      }

      await Promise.all([
        qc.invalidateQueries({ queryKey: ["products"] }),
        qc.invalidateQueries({ queryKey: ["costs"] }),
        qc.invalidateQueries({ queryKey: ["categories"] }),
        qc.invalidateQueries({ queryKey: ["stock"] }),
        qc.invalidateQueries({ queryKey: ["active-product-count"] }),
      ]);
      setDone(
        `${imported} produto(s) importado(s)${costs ? `, ${costs} custo(s) atualizado(s)` : ""}${
          stockEntries ? ` e estoque inicial lançado em ${stockEntries} produto(s)` : ""
        }.`,
      );
      setResult(null);
      setFileName("");
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setImporting(false);
      setProgress("");
    }
  }

  if (!isOwner) {
    return (
      <>
        <PageHeader title="Importar produtos" />
        <Panel>
          <p className="text-sm text-muted-foreground">
            Somente o proprietário pode importar produtos.
          </p>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Importar produtos"
        description="Traga sua base de outro sistema: relatório em PDF, planilha XLSX ou CSV."
        actions={
          <Button asChild variant="outline">
            <Link to="/produtos">
              <ArrowLeft /> Voltar para produtos
            </Link>
          </Button>
        }
      />

      <div className="space-y-4">
        <Panel>
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInput.current?.click()}
            onKeyDown={(e) => e.key === "Enter" && fileInput.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFile(e.dataTransfer.files[0]);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/60"
            }`}
          >
            {reading ? (
              <Loader2 className="size-8 animate-spin text-muted-foreground" />
            ) : (
              <FileUp className="size-8 text-muted-foreground" />
            )}
            <p className="font-medium">
              {reading
                ? `Lendo ${fileName}…`
                : fileName || "Clique para escolher o arquivo ou arraste para cá"}
            </p>
            <p className="max-w-lg text-sm text-muted-foreground">
              Aceita o relatório de mercadorias em PDF do seu sistema atual, planilha .xlsx ou
              arquivo .csv com código, descrição, código de barras, custo, preço e estoque. O
              arquivo é lido no seu navegador e nada é gravado antes da sua confirmação.
            </p>
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.xlsx,.csv,.txt"
              className="hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <FileText className="size-4" /> PDF do sistema atual
            </span>
            <span className="flex items-center gap-1.5">
              <FileSpreadsheet className="size-4" /> Planilha ou CSV
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={downloadTemplate}>
              <Download /> Baixar modelo de planilha
            </Button>
          </div>
        </Panel>

        {done && (
          <Panel>
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex size-11 items-center justify-center rounded-full bg-green-600/10 text-green-700">
                <CheckCircle2 className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Importação concluída</p>
                <p className="text-sm text-muted-foreground">{done}</p>
              </div>
              <Button onClick={() => navigate({ to: "/produtos" })}>Ver produtos</Button>
            </div>
          </Panel>
        )}

        {result && summary && (
          <Panel>
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold">Confira antes de importar</h2>
                <p className="text-sm text-muted-foreground">
                  {summary.total} produto(s) lido(s) de {fileName}: {summary.news} novo(s) e{" "}
                  {summary.updates} já cadastrado(s) pelo código, que serão atualizados com
                  descrição, preço e custo do arquivo.
                  {summary.withStock > 0 &&
                    ` ${summary.withStock} produto(s) têm estoque no arquivo (${qty(summary.stockUnits)} unidades).`}
                </p>
              </div>

              {(result.warnings.length > 0 || result.errors.length > 0) && (
                <div className="space-y-2">
                  {[...result.warnings, ...result.errors.slice(0, 5)].map((message) => (
                    <p
                      key={message}
                      className="flex items-start gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-900"
                    >
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      {message}
                    </p>
                  ))}
                  {result.errors.length > 5 && (
                    <p className="text-sm text-muted-foreground">
                      E mais {result.errors.length - 5} linha(s) ignorada(s).
                    </p>
                  )}
                </div>
              )}

              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Código</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="hidden md:table-cell">Cód. barras</TableHead>
                      <TableHead className="text-right">Custo</TableHead>
                      <TableHead className="text-right">Preço</TableHead>
                      <TableHead className="text-right">Estoque</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.products.slice(0, 30).map((product) => (
                      <TableRow key={product.internalCode}>
                        <TableCell className="tabular text-xs">{product.internalCode}</TableCell>
                        <TableCell>
                          {product.description}
                          {product.soldByWeight && (
                            <span className="ml-2 text-xs text-muted-foreground">por KG</span>
                          )}
                        </TableCell>
                        <TableCell className="tabular hidden text-xs md:table-cell">
                          {product.barcode ?? "—"}
                        </TableCell>
                        <TableCell className="tabular text-right">
                          {product.cost != null && product.cost > 0 ? brl(product.cost) : "—"}
                        </TableCell>
                        <TableCell className="tabular text-right">
                          {brl(product.salePrice)}
                        </TableCell>
                        <TableCell className="tabular text-right">
                          {product.stock != null ? qty(product.stock) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {result.products.length > 30 && (
                <p className="-mt-3 text-xs text-muted-foreground">
                  Mostrando os 30 primeiros de {result.products.length} produtos.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={importStock}
                    onCheckedChange={(checked) => setImportStock(checked === true)}
                  />
                  Lançar o estoque do arquivo onde o saldo ainda é zero
                </label>
                {importStock && <StoreSelect value={store} onChange={setStore} />}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  className="h-11 rounded-xl px-6 text-base font-semibold"
                  disabled={importing || !result.products.length || (importStock && !store)}
                  onClick={() => void confirmImport()}
                >
                  {importing ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> {progress || "Importando…"}
                    </>
                  ) : (
                    `Importar ${summary.total} produto(s)`
                  )}
                </Button>
                <Button
                  variant="ghost"
                  disabled={importing}
                  onClick={() => {
                    setResult(null);
                    setFileName("");
                  }}
                >
                  Cancelar
                </Button>
                <Label className="text-xs text-muted-foreground">
                  Produtos já cadastrados com o mesmo código são atualizados; nenhum produto é
                  apagado.
                </Label>
              </div>
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
