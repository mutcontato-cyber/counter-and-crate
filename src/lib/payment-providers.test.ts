import { describe, expect, it } from "vitest";
import { checkoutAccounts, feeFor } from "./payment-providers";
const acc = (id: string, o: Partial<{ status: string; active: boolean; methods: string[]; is_default: boolean }> = {}) => ({ id, status: "conectado", active: true, methods: ["pix"], is_default: false, ...o });
describe("Central de Pagamentos", () => {
  it("nunca oferece instituição sem conexão verificada, inativa ou sem a modalidade", () => {
    const list = [acc("ok"), acc("wait", { status: "aguardando" }), acc("off", { active: false }), acc("card", { methods: ["credito"] })];
    expect(checkoutAccounts(list, "pix", [], "u1", false).map(a => a.id)).toEqual(["ok"]);
  });
  it("respeita restrição por operador e coloca a padrão primeiro", () => {
    const list = [acc("a"), acc("b", { is_default: true })];
    const access = [{ account_id: "a", user_id: "outro" }];
    expect(checkoutAccounts(list, "pix", access, "u1", false).map(a => a.id)).toEqual(["b"]);
    expect(checkoutAccounts(list, "pix", access, "u1", true).map(a => a.id)).toEqual(["b", "a"]);
  });
  it("calcula taxa cadastrada e valor líquido", () => expect(feeFor(2.5, 0.5, 200)).toEqual({ fee: 5.5, net: 194.5 }));
});
