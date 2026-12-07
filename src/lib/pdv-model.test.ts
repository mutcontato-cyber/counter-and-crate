import { describe, expect, it } from "vitest";
import { cartTotals, validQuantity, paymentSummary, registerIsOccupied, type PdvItem } from "./pdv-model";
const item: PdvItem = {
  id: "1",
  product_id: "1",
  code: "001",
  description: "Teste",
  quantity: 2,
  unit_price: 12.9,
  discount: 0,
  sold_by_weight: false,
};
describe("Frente de Caixa", () => {
  it("não oferece um caixa ocupado mesmo sem acesso à sessão de outro funcionário", () => {
    const availability = [{ register_id: "caixa-1", occupied: true }, { register_id: "caixa-2", occupied: false }];
    expect(registerIsOccupied(availability, "caixa-1")).toBe(true);
    expect(registerIsOccupied(availability, "caixa-2")).toBe(false);
    expect(registerIsOccupied(availability, "caixa-desconhecido")).toBe(true);
  });
  it("recalcula total com quantidade, desconto e acréscimo", () =>
    expect(cartTotals([item], 3, 1)).toMatchObject({ subtotal: 25.8, total: 23.8, units: 2 }));
  it("permite pagamento dividido com troco apenas no dinheiro", () =>
    expect(
      paymentSummary(25.8, [
        { method: "pix_manual", amount: 10 },
        { method: "dinheiro", amount: 20 },
      ]),
    ).toEqual({ paid: 30, missing: 0, change: 4.2, valid: true }));
  it("não dá troco sobre cartões ou PIX", () =>
    expect(paymentSummary(20, [{ method: "credito_manual", amount: 21 }]).valid).toBe(false));
  it("não finaliza pagamento insuficiente", () =>
    expect(paymentSummary(20, [{ method: "dinheiro", amount: 19 }])).toMatchObject({
      missing: 1,
      valid: false,
    }));
  it("permite fiado parcial com dinheiro sem usar fiado para gerar troco", () => {
    expect(paymentSummary(100, [{method:"fiado",amount:80},{method:"dinheiro",amount:30}])).toMatchObject({valid:true,change:10});
    expect(paymentSummary(100, [{method:"fiado",amount:110},{method:"dinheiro",amount:20}]).valid).toBe(false);
  });
  it("somente produtos por peso aceitam frações", () => {
    expect(validQuantity(1.5, false)).toBe(false);
    expect(validQuantity(1.5, true)).toBe(true);
    expect(validQuantity(0, true)).toBe(false);
  });
  it("arredonda cada linha antes de somar", () =>
    expect(
      cartTotals([{ ...item, quantity: 0.333, unit_price: 10, sold_by_weight: true }]).total,
    ).toBe(3.33));
});
