import { describe, it, expect } from "vitest";
import { entryQty, lineStatus } from "./nfe";

describe("conferência de NF-e", () => {
  it("nota informa 20, chegaram 15: quantidade inferior", () => expect(lineStatus(20, 15, "ok")).toBe("falta"));
  it("chegou mais que o faturado: quantidade superior", () => expect(lineStatus(10, 12, "ok")).toBe("sobra"));
  it("quantidade igual: correto", () => expect(lineStatus(10, 10, "ok")).toBe("ok"));
  it("produto não entregue", () => expect(lineStatus(10, 5, "nao_chegou")).toBe("nao_chegou"));
});

describe("entrada no estoque", () => {
  it("parcial entra só o que chegou quando faltou", () => expect(entryQty("parcial", 20, 15, "falta")).toBe(15));
  it("parcial não entra item danificado", () => expect(entryQty("parcial", 10, 10, "danificado")).toBe(0));
  it("sobra entra só o faturado", () => expect(entryQty("parcial", 10, 12, "sobra")).toBe(10));
  it("integral entra o faturado", () => expect(entryQty("integral", 8, null, "ok")).toBe(8));
});
