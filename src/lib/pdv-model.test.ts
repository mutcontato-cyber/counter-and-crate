import { describe, expect, it } from "vitest";
import { cartTotals, validQuantity, paymentSummary, type PdvItem } from "./pdv-model";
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
