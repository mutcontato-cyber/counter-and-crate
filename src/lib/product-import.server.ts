import type { signedProductImportInput } from "./product-import.inputs";

type SignedImport = ReturnType<typeof signedProductImportInput>;

/**
 * Importa um lote de produtos na empresa do proprietário do e-mail informado.
 * Só roda a partir de pedido assinado pelo servidor do domínio próprio
 * (conferido em cloud-operations.server.ts). Produtos com o mesmo código
 * interno são atualizados; o estoque só entra onde ainda está zerado, para
 * nunca apagar saldo já movimentado.
 */
export async function signedProductImportOperation(data: SignedImport) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

  const { data: users, error: usersError } = await db.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (usersError) throw new Error("Não foi possível consultar a conta");
  const user = users.users.find((candidate) => candidate.email?.toLowerCase() === data.email);
  if (!user) throw new Error(`Conta não encontrada para ${data.email}`);

  const { data: companies, error: companiesError } = await db
    .from("companies")
    .select("id, name")
    .eq("created_by", user.id)
    .order("created_at");
  if (companiesError) throw new Error("Não foi possível consultar a empresa da conta");
  if (!companies?.length) throw new Error(`A conta ${data.email} ainda não tem empresa cadastrada`);
  if (companies.length > 1) {
    throw new Error(
      `A conta ${data.email} tem mais de uma empresa (${companies.map((c) => c.name).join(", ")}); importação assistida exige escolher a empresa`,
    );
  }
  const company = companies[0] as (typeof companies)[number];

  const { data: stores } = await db
    .from("stores")
    .select("id, name")
    .eq("company_id", company.id)
    .eq("active", true)
    .order("created_at");
  const store = stores?.[0] ?? null;

  const existing: { id: string; internal_code: string; barcode: string | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error: existingError } = await db
      .from("products")
      .select("id, internal_code, barcode")
      .eq("company_id", company.id)
      .order("internal_code")
      .range(from, from + 999);
    if (existingError) throw new Error("Não foi possível conferir os produtos atuais");
    existing.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const existingByCode = new Map(existing.map((p) => [p.internal_code, p]));
  const existingByBarcode = new Map(
    existing.filter((p) => p.barcode).map((p) => [p.barcode as string, p]),
  );
  const matchedByCode = data.products.filter((p) => existingByCode.has(p.internalCode)).length;
  const barcodeConflicts = data.products.filter(
    (p) =>
      p.barcode &&
      existingByBarcode.has(p.barcode) &&
      existingByBarcode.get(p.barcode)?.internal_code !== p.internalCode,
  ).length;

  const summary = {
    companyName: company.name,
    storeName: store?.name ?? null,
    existingCount: existing.length,
    batchSize: data.products.length,
    matchedByCode,
    barcodeConflicts,
    newCount: data.products.length - matchedByCode,
  };
  if (data.mode === "check") return { ...summary, imported: 0, costs: 0, stockEntries: 0 };

  // Categorias do arquivo são criadas se ainda não existirem.
  const categoryNames = [
    ...new Set(data.products.map((p) => p.category).filter((name): name is string => !!name)),
  ];
  const categoryIds = new Map<string, string>();
  if (categoryNames.length) {
    const { data: categories, error } = await db
      .from("categories")
      .upsert(
        categoryNames.map((name) => ({ company_id: company.id, name })),
        { onConflict: "company_id,name" },
      )
      .select("id, name");
    if (error) throw new Error("Não foi possível criar as categorias do arquivo");
    for (const category of categories ?? []) categoryIds.set(category.name, category.id);
  }

  const rows = data.products.map((product) => ({
    company_id: company.id,
    internal_code: product.internalCode,
    description: product.description,
    // Código de barras já usado por outro produto fica de fora, sem travar o lote.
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
  }));
  const { data: saved, error: saveError } = await db
    .from("products")
    .upsert(rows, { onConflict: "company_id,internal_code" })
    .select("id, internal_code");
  if (saveError) throw new Error(`Não foi possível importar os produtos: ${saveError.message}`);
  const idByCode = new Map((saved ?? []).map((p) => [p.internal_code, p.id]));

  const costs = data.products
    .filter((p) => p.cost != null && p.cost > 0 && idByCode.has(p.internalCode))
    .map((p) => ({
      product_id: idByCode.get(p.internalCode) as string,
      company_id: company.id,
      cost: p.cost as number,
      updated_at: new Date().toISOString(),
    }));
  if (costs.length) {
    const { error } = await db.from("product_costs").upsert(costs);
    if (error) throw new Error("Produtos importados, mas os custos não foram salvos");
  }

  let stockEntries = 0;
  if (data.importStock && store) {
    const withStock = data.products.filter(
      (p) => p.stock != null && p.stock > 0 && idByCode.has(p.internalCode),
    );
    if (withStock.length) {
      const ids = withStock.map((p) => idByCode.get(p.internalCode) as string);
      const { data: levels } = await db
        .from("stock_levels")
        .select("product_id, quantity")
        .eq("store_id", store.id)
        .in("product_id", ids);
      const levelByProduct = new Map((levels ?? []).map((l) => [l.product_id, Number(l.quantity)]));
      const entries = withStock.filter(
        (p) => (levelByProduct.get(idByCode.get(p.internalCode) as string) ?? 0) === 0,
      );
      if (entries.length) {
        const { error: levelError } = await db.from("stock_levels").upsert(
          entries.map((p) => ({
            company_id: company.id,
            store_id: store.id,
            product_id: idByCode.get(p.internalCode) as string,
            quantity: p.stock as number,
            updated_at: new Date().toISOString(),
          })),
          { onConflict: "store_id,product_id" },
        );
        if (levelError) throw new Error("Produtos importados, mas o estoque inicial não foi salvo");
        const { error: movementError } = await db.from("stock_movements").insert(
          entries.map((p) => ({
            company_id: company.id,
            store_id: store.id,
            product_id: idByCode.get(p.internalCode) as string,
            type: "entrada" as const,
            quantity: p.stock as number,
            balance_after: p.stock as number,
            reason: "Estoque inicial da importação de produtos",
            created_by: user.id,
          })),
        );
        if (movementError) throw new Error("Estoque salvo, mas o registro da movimentação falhou");
        stockEntries = entries.length;
      }
    }
  }

  return { ...summary, imported: saved?.length ?? 0, costs: costs.length, stockEntries };
}
