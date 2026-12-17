/**
 * Leitura de bases de produtos para importação: relatório em PDF de outro
 * sistema (ex.: "Mercadorias cadastradas"), planilha (.xlsx) e CSV.
 * Tudo roda no navegador da pessoa; nenhum arquivo sai da máquina dela
 * antes da confirmação na tela de importação.
 */

export type ImportedProduct = {
  internalCode: string;
  description: string;
  barcode: string | null;
  brand: string | null;
  category: string | null;
  cost: number | null;
  salePrice: number;
  stock: number | null;
  active: boolean;
  soldByWeight: boolean;
};

export type ProductImportResult = {
  products: ImportedProduct[];
  /** Linhas que não puderam ser aproveitadas, com o motivo. */
  errors: string[];
  /** Avisos que não impedem a importação (duplicados, estoque negativo…). */
  warnings: string[];
  totalRows: number;
};

/** "1.234,56", "1234.56", "R$ 9,99", "-2,000000" → número. Vazio → null. */
export function parsePtBrNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value == null) return null;
  const text = String(value).trim().replace(/R\$\s*/i, "").replace(/\s/g, "");
  if (!text) return null;
  const normalized = text.includes(",")
    ? text.replace(/\./g, "").replace(",", ".")
    : text;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

function cleanText(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function cleanBarcode(value: unknown): string | null {
  const digits = cleanText(value).replace(/\.0+$/, "");
  return digits ? digits : null;
}

function isSoldByWeight(description: string, unit?: unknown): boolean {
  const normalizedUnit = cleanText(unit).toUpperCase();
  if (normalizedUnit === "KG" || normalizedUnit === "KGS") return true;
  // "BANANA KG" é vendido por quilo; "ARROZ 5 KG" e "RAÇÃO 25KG" são pacotes.
  return /(?<!\d)\sKG$/i.test(description.trim());
}

type RawProductRow = Partial<
  Record<
    | "internalCode"
    | "description"
    | "barcode"
    | "brand"
    | "category"
    | "cost"
    | "salePrice"
    | "stock"
    | "status"
    | "unit",
    unknown
  >
>;

function normalizeRow(
  row: RawProductRow,
  line: number,
  errors: string[],
): ImportedProduct | null {
  const description = cleanText(row.description);
  if (!description) {
    errors.push(`Linha ${line}: produto sem descrição, ignorado.`);
    return null;
  }
  const salePrice = parsePtBrNumber(row.salePrice);
  if (salePrice == null || salePrice < 0) {
    errors.push(`Linha ${line} (${description}): preço de venda inválido, ignorado.`);
    return null;
  }
  const barcode = cleanBarcode(row.barcode);
  const internalCode =
    cleanText(row.internalCode) || barcode || `IMP-${String(line).padStart(4, "0")}`;
  const status = cleanText(row.status).toLowerCase();
  return {
    internalCode,
    description,
    barcode,
    brand: cleanText(row.brand) || null,
    category: cleanText(row.category) || null,
    cost: parsePtBrNumber(row.cost),
    salePrice,
    stock: parsePtBrNumber(row.stock),
    active: !["inativo", "inativa", "não", "nao", "false", "0"].includes(status),
    soldByWeight: isSoldByWeight(description, row.unit),
  };
}

function finish(rows: (ImportedProduct | null)[], errors: string[]): ProductImportResult {
  const warnings: string[] = [];
  const byCode = new Map<string, ImportedProduct>();
  let duplicatedCodes = 0;
  for (const product of rows) {
    if (!product) continue;
    if (byCode.has(product.internalCode)) duplicatedCodes++;
    byCode.set(product.internalCode, product);
  }
  if (duplicatedCodes > 0) {
    warnings.push(
      `${duplicatedCodes} código(s) repetido(s) no arquivo: vale a última ocorrência de cada um.`,
    );
  }
  const seenBarcodes = new Set<string>();
  let duplicatedBarcodes = 0;
  let negativeStock = 0;
  for (const product of byCode.values()) {
    if (product.barcode) {
      if (seenBarcodes.has(product.barcode)) {
        duplicatedBarcodes++;
        product.barcode = null;
      } else {
        seenBarcodes.add(product.barcode);
      }
    }
    if (product.stock != null && product.stock < 0) {
      negativeStock++;
      product.stock = 0;
    }
  }
  if (duplicatedBarcodes > 0) {
    warnings.push(
      `${duplicatedBarcodes} código(s) de barras repetido(s): mantido só no primeiro produto.`,
    );
  }
  if (negativeStock > 0) {
    warnings.push(`${negativeStock} produto(s) com estoque negativo no arquivo: importados com estoque zero.`);
  }
  return {
    products: [...byCode.values()],
    errors,
    warnings,
    totalRows: rows.length,
  };
}

// ---------------------------------------------------------------------------
// Planilha e CSV: primeira linha é o cabeçalho, colunas reconhecidas pelo nome.
// ---------------------------------------------------------------------------

const COLUMN_ALIASES: Record<keyof RawProductRow, string[]> = {
  internalCode: ["codigo", "codigo interno", "cod", "referencia interna", "sku"],
  description: ["descricao", "produto", "nome", "mercadoria", "item"],
  barcode: ["codigo de barras", "cod barras", "barcode", "ean", "gtin"],
  brand: ["marca", "fabricante"],
  category: ["categoria", "secao", "grupo", "departamento"],
  cost: ["custo", "preco de custo", "custo r$", "valor custo"],
  salePrice: ["preco", "preco de venda", "preco venda", "valor", "preco r$", "preco varejo"],
  stock: ["estoque", "qtd estoque", "quantidade", "qtd", "saldo"],
  status: ["status", "ativo", "situacao"],
  unit: ["unidade", "un", "medida"],
};

function normalizeHeader(value: unknown): string {
  return cleanText(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9$ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseProductTable(table: unknown[][]): ProductImportResult {
  const errors: string[] = [];
  const headerIndex = table.findIndex((row) =>
    row.some((cell) => COLUMN_ALIASES.description.includes(normalizeHeader(cell))),
  );
  if (headerIndex < 0) {
    return {
      products: [],
      errors: ["Não encontrei a coluna de descrição/produto na primeira linha do arquivo."],
      warnings: [],
      totalRows: 0,
    };
  }
  const headers = (table[headerIndex] ?? []).map(normalizeHeader);
  const columnOf = (field: keyof RawProductRow) =>
    headers.findIndex((header) => COLUMN_ALIASES[field].includes(header));
  const columns = Object.fromEntries(
    (Object.keys(COLUMN_ALIASES) as (keyof RawProductRow)[]).map((field) => [
      field,
      columnOf(field),
    ]),
  ) as Record<keyof RawProductRow, number>;
  if (columns.salePrice < 0) {
    return {
      products: [],
      errors: ["Não encontrei a coluna de preço de venda no arquivo."],
      warnings: [],
      totalRows: 0,
    };
  }
  const rows = table.slice(headerIndex + 1).map((cells, index) => {
    if (cells.every((cell) => cleanText(cell) === "")) return null;
    const row: RawProductRow = {};
    for (const [field, column] of Object.entries(columns) as [keyof RawProductRow, number][]) {
      if (column >= 0) row[field] = cells[column];
    }
    return normalizeRow(row, headerIndex + index + 2, errors);
  });
  return finish(rows, errors);
}

export function parseProductCsv(text: string): ProductImportResult {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [";", "\t", ","].sort(
    (a, b) => firstLine.split(b).length - firstLine.split(a).length,
  )[0];
  const table: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (quoted) {
      if (char === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      table.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    table.push(row);
  }
  return parseProductTable(table);
}

// ---------------------------------------------------------------------------
// PDF: relatório tabular de outro sistema. Os trechos de texto vêm com a
// posição na página; agrupamos por linha e separamos pelas colunas do
// cabeçalho (Descrição, Cód Barras, Custo, Preço, Qtd Estoque, Status…).
// ---------------------------------------------------------------------------

export type PdfTextItem = { text: string; x: number; y: number; page: number };

type PdfColumn = { field: string; x: number };

const PDF_COLUMNS: { field: string; labels: string[] }[] = [
  { field: "description", labels: ["descrição", "descricao", "produto", "mercadoria"] },
  { field: "barcode", labels: ["cód barras", "cod barras", "código de barras", "barcode", "ean"] },
  { field: "reference", labels: ["referência", "referencia"] },
  { field: "location", labels: ["localização", "localizacao"] },
  { field: "cost", labels: ["custo"] },
  { field: "salePrice", labels: ["preço", "preco"] },
  { field: "stock", labels: ["qtd", "estoque", "quantidade"] },
  { field: "status", labels: ["status", "situação", "situacao"] },
];

export function parseProductPdfItems(items: PdfTextItem[]): ProductImportResult {
  const errors: string[] = [];
  // Agrupa os trechos em linhas (mesma página, altura parecida).
  const lines: { page: number; y: number; items: PdfTextItem[] }[] = [];
  const sorted = [...items]
    .filter((item) => item.text.trim() !== "")
    .sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  for (const item of sorted) {
    const line = lines[lines.length - 1];
    if (line && line.page === item.page && Math.abs(line.y - item.y) <= 2) {
      line.items.push(item);
    } else {
      lines.push({ page: item.page, y: item.y, items: [item] });
    }
  }
  for (const line of lines) line.items.sort((a, b) => a.x - b.x);

  let columns: PdfColumn[] = [];
  const rows: (ImportedProduct | null)[] = [];
  let last: ImportedProduct | null = null;

  const columnField = (x: number): string | null => {
    let field: string | null = null;
    for (const column of columns) {
      if (x >= column.x - 6) field = column.field;
    }
    return field;
  };

  for (const line of lines) {
    const texts = line.items.map((item) => item.text.trim().toLowerCase());
    const isHeader =
      texts.some((text) => (PDF_COLUMNS[0]?.labels ?? []).includes(text)) &&
      texts.some((text) => ["custo", "preço", "preco"].includes(text));
    if (isHeader) {
      columns = line.items.flatMap((item) => {
        const label = item.text.trim().toLowerCase();
        const column = PDF_COLUMNS.find((candidate) => candidate.labels.includes(label));
        return column ? [{ field: column.field, x: item.x }] : [];
      });
      continue;
    }
    if (!columns.length) continue;

    const first = line.items[0] as PdfTextItem;
    // O código pode vir colado na descrição ("66 AMAC…") ou em trecho próprio.
    const codeMatch =
      first.text.trim().match(/^(\d+)\s+(.+)$/) ??
      first.text.trim().match(/^(\d+)$/)?.concat("") ??
      null;
    const fields: Record<string, string[]> = {};
    for (const item of line.items) {
      // Datas e horas (última compra/venda) não fazem parte do cadastro.
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(item.text.trim())) continue;
      if (/^\d{2}:\d{2}(:\d{2})?$/.test(item.text.trim())) continue;
      const field = columnField(item.x);
      if (!field) continue;
      (fields[field] ??= []).push(item.text.trim());
    }
    const description = cleanText((fields['description'] ?? []).join(" "));

    if (!codeMatch || (!codeMatch[2] && !description)) {
      // Linha de continuação: a descrição quebrou para a linha de baixo.
      if (last && description && line.items.length === 1 && columnField(first.x) === "description") {
        last.description = cleanText(`${last.description} ${description}`);
        last.soldByWeight = isSoldByWeight(last.description);
      }
      continue;
    }

    const row: RawProductRow = {
      internalCode: codeMatch[1],
      description: cleanText(codeMatch[2]),
      barcode: (fields['barcode'] ?? []).join(" "),
      cost: (fields['cost'] ?? []).join(" "),
      salePrice: (fields['salePrice'] ?? []).join(" "),
      stock: (fields['stock'] ?? []).join(" "),
      status: (fields['status'] ?? []).join(" "),
    };
    // Sem coluna de descrição separada, o nome vem junto do código.
    if (!fields['description']?.length) row.description = cleanText(codeMatch[2]);
    else if (!description.startsWith(codeMatch[1] ?? '')) row.description = description;
    else row.description = cleanText(description.slice((codeMatch[1] ?? '').length));
    // Descrição longa às vezes encosta na coluna do código de barras e os
    // dois vêm no mesmo trecho de texto: separa o número do final.
    if (!cleanText(row.barcode)) {
      const trailing = String(row.description).match(/^(.*?)\s(\d{8,14})$/);
      if (trailing) {
        row.description = trailing[1] ?? '';
        row.barcode = trailing[2];
      }
    }

    const product = normalizeRow(row, rows.length + 1, errors);
    rows.push(product);
    last = product;
  }

  if (!columns.length) {
    return {
      products: [],
      errors: [
        "Não reconheci uma tabela de produtos neste PDF. Se ele veio de outro sistema, exporte a lista de mercadorias em PDF, planilha ou CSV e tente de novo.",
      ],
      warnings: [],
      totalRows: 0,
    };
  }
  return finish(rows, errors);
}

/** Modelo de planilha/CSV para a pessoa preencher e importar. */
export const PRODUCT_IMPORT_TEMPLATE = [
  "codigo;descricao;codigo de barras;marca;categoria;custo;preco;estoque;unidade",
  "1;Arroz branco 5kg;7890000000017;Marca Exemplo;Mercearia;19,50;27,90;10;UN",
  "2;Banana prata;; ;Hortifruti;3,80;6,99;25;KG",
].join("\n");
