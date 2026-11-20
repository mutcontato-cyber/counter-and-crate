import { describe, expect, it } from "vitest";
import { parseNcmCatalog, searchNcm } from "./fiscal-catalog";

const catalog = parseNcmCatalog({ Data_Ultima_Atualizacao_NCM: "Vigente em 19/11/2026", Nomenclaturas: [
  { Codigo: "10", Descricao: "Cereais." },
  { Codigo: "10.06", Descricao: "Arroz." },
  { Codigo: "1006.30", Descricao: "Arroz semibranqueado ou branqueado" },
  { Codigo: "1006.30.21", Descricao: "-- Polido" },
  { Codigo: "1006.30.29", Descricao: "-- Outros" },
  { Codigo: "09", Descricao: "Café, chá, mate e especiarias" },
  { Codigo: "0901.21.00", Descricao: "Café torrado, não descafeinado" },
] });

describe("official fiscal suggestions", () => {
  it("suggests complete NCM codes as the user types a code", () => {
    expect(searchNcm(catalog, "1006.30").map((row) => row.code)).toEqual(["10063021", "10063029"]);
  });
  it("finds a product by description including its classification parents", () => {
    expect(searchNcm(catalog, "arroz polido").map((row) => row.code)).toEqual(["10063021"]);
  });
  it("ignores accents when searching fiscal descriptions", () => {
    expect(searchNcm(catalog, "cafe torrado")[0]?.code).toBe("09012100");
  });
  it("never invents CEST or tax profiles from an NCM", () => {
    expect(searchNcm(catalog, "10063021")[0]).toEqual({ code: "10063021", description: "Cereais. › Arroz. › Arroz semibranqueado ou branqueado › Polido" });
  });
  it("rejects invalid official responses instead of giving fake suggestions", () => {
    expect(() => parseNcmCatalog({ Nomenclaturas: [] })).toThrow();
  });
});