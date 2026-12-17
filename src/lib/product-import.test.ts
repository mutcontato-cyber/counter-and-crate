import { expect, it } from "vitest";
import {
  parseProductCsv,
  parseProductPdfItems,
  parseProductTable,
  parsePtBrNumber,
  type PdfTextItem,
} from "./product-import";

it("parses Brazilian numbers", () => {
  expect(parsePtBrNumber("1.234,56")).toBe(1234.56);
  expect(parsePtBrNumber("5,840000")).toBe(5.84);
  expect(parsePtBrNumber("R$ 9,99")).toBe(9.99);
  expect(parsePtBrNumber("-2,000000")).toBe(-2);
  expect(parsePtBrNumber("")).toBeNull();
  expect(parsePtBrNumber(12.5)).toBe(12.5);
});

it("parses a CSV with Portuguese headers", () => {
  const result = parseProductCsv(
    [
      "codigo;descricao;codigo de barras;custo;preco;estoque;unidade",
      "1;Arroz branco 5kg;7890000000017;19,50;27,90;10;UN",
      "2;Banana prata;;3,80;6,99;25;KG",
      "3;Sem preço;7890000000031;1,00;;0;UN",
    ].join("\n"),
  );
  expect(result.products).toHaveLength(2);
  expect(result.products[0]).toMatchObject({
    internalCode: "1",
    description: "Arroz branco 5kg",
    barcode: "7890000000017",
    cost: 19.5,
    salePrice: 27.9,
    stock: 10,
    soldByWeight: false,
  });
  expect(result.products[1]?.soldByWeight).toBe(true);
  expect(result.errors).toHaveLength(1);
});

it("parses spreadsheet rows and reports duplicates and negative stock", () => {
  const result = parseProductTable([
    ["Código", "Descrição", "Cód Barras", "Custo", "Preço", "Qtd Estoque", "Status"],
    [1, "Produto A", "7891111111111", 2, 5, -3, "Ativo"],
    [1, "Produto A novo", "7891111111111", 2.5, 6, 4, "Ativo"],
    [2, "Produto B", "7891111111111", 1, 3, 2, "Inativo"],
  ]);
  expect(result.products).toHaveLength(2);
  expect(result.products[0]?.description).toBe("Produto A novo");
  expect(result.products[1]?.barcode).toBeNull();
  expect(result.products[1]?.active).toBe(false);
  expect(result.warnings.length).toBeGreaterThanOrEqual(2);
});

function item(text: string, x: number, y: number): PdfTextItem {
  return { text, x, y, page: 1 };
}

it("parses an ERP product report PDF by columns", () => {
  const items: PdfTextItem[] = [
    item("Código", 38, 466),
    item("Descrição", 80, 466),
    item("Cód Barras", 268, 466),
    item("Referência", 335, 466),
    item("Localização", 402, 466),
    item("Custo", 468, 466),
    item("Preço", 511, 466),
    item("Qtd", 553, 466),
    item("Status", 741, 466),
    // Código colado na descrição, estoque negativo e data da última venda.
    item("2 CHOC TALENTO AVELA 25G", 72, 434),
    item("78907461", 268, 434),
    item("1,380000", 474, 434),
    item("2,49", 534, 434),
    item("-2,000000", 568, 434),
    item("26/02/2026", 686, 434),
    item("Ativo", 741, 434),
    // Código em trecho separado e descrição quebrada em duas linhas.
    item("66", 67, 418),
    item("AMAC DOWNY BRISA DE VERAO", 80, 418),
    item("7506195143834", 268, 418),
    item("9,860000", 474, 418),
    item("14,50", 529, 418),
    item("0,00", 588, 418),
    item("Ativo", 741, 418),
    item("500ML", 80, 406),
    // Vendido por quilo.
    item("72 BANANA KG", 72, 390),
    item("7535649433689", 268, 390),
    item("6,530000", 474, 390),
    item("8,75", 534, 390),
    item("0,00", 588, 390),
    item("Ativo", 741, 390),
  ];
  const result = parseProductPdfItems(items);
  expect(result.errors).toEqual([]);
  expect(result.products).toHaveLength(3);
  expect(result.products[0]).toMatchObject({
    internalCode: "2",
    description: "CHOC TALENTO AVELA 25G",
    barcode: "78907461",
    cost: 1.38,
    salePrice: 2.49,
    stock: 0,
  });
  expect(result.products[1]?.description).toBe("AMAC DOWNY BRISA DE VERAO 500ML");
  expect(result.products[2]?.soldByWeight).toBe(true);
  expect(result.warnings[0]).toContain("estoque negativo");
});

it("rejects a PDF without a product table", () => {
  const result = parseProductPdfItems([item("Contrato de locação", 40, 500)]);
  expect(result.products).toEqual([]);
  expect(result.errors[0]).toContain("Não reconheci");
});
