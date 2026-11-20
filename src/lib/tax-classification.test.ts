import { describe, expect, it } from "vitest";
import { parseTaxClassifications, searchTaxClassifications, parseTaxRate } from "./tax-classification";
const entries = parseTaxClassifications('var dadosOriginais = ' + JSON.stringify([{ Cst: "000", NomeCst: "Tributação integral", ClassificacoesTributarias: [{ CodClassTrib: "000001", NomeClassTrib: "Situações tributadas integralmente pelo IBS e CBS.", PercRedCbs: 0, PercRedIbs: 0 }, { CodClassTrib: "000002", NomeClassTrib: "Expirado", DthFimVig: "2020-01-01" }] }]) + ';', "2026-11-20");
describe("classification and rates", () => {
  it("selects the shared CBS/IBS classification and its official CST", () => {
    expect(searchTaxClassifications(entries, "000001")[0]).toMatchObject({ code: "000001", cst: "000" });
  });
  it("does not confuse official reduction percentages with tax rates", () => {
    expect(entries[0]).not.toHaveProperty("cbs_rate");
    expect(entries[0]).not.toHaveProperty("ibs_rate");
  });
  it("excludes classifications outside validity", () => { expect(entries.map((e) => e.code)).toEqual(["000001"]); });
  it("stores each entered rate independently and preserves zero", () => {
    expect([parseTaxRate("0,9"), parseTaxRate("0,1"), parseTaxRate("0")]).toEqual([0.9, 0.1, 0]);
    expect(parseTaxRate("")).toBeNull();
  });
});