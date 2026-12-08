import { describe, it, expect } from "vitest";
import { hasPanelAccess, operationalHome } from "./roles";

describe("acesso ao painel administrativo", () => {
  it("operador de caixa não acessa o painel e vai ao PDV", () => {
    expect(hasPanelAccess(["operador_caixa"])).toBe(false);
    expect(operationalHome(["operador_caixa"])).toBe("/pdv");
  });
  it("conferente não acessa o painel e vai à conferência", () => {
    expect(hasPanelAccess(["conferente"])).toBe(false);
    expect(operationalHome(["conferente"])).toBe("/conferencia");
  });
  it("proprietário acessa o painel", () => {
    expect(hasPanelAccess(["proprietario"])).toBe(true);
    expect(operationalHome(["proprietario"])).toBeNull();
  });
  it("sem funções não ganha acesso", () => {
    expect(hasPanelAccess([])).toBe(false);
  });
});
