import { describe, expect, it } from "vitest";
import { analyzeDiscount } from "./discount-analysis";

describe("analyzeDiscount", () => {
  it("sem imposto: desconto máximo é o lucro", () => {
    const a = analyzeDiscount({ original: 100, costTotal: 60, taxPercent: 0, requestedDiscount: 30 });
    expect(a.profit).toBe(40);
    expect(a.breakEvenPrice).toBe(60);
    expect(a.maxDiscount).toBe(40);
    expect(a.maxDiscountPercent).toBe(40);
    expect(a.profitAfter).toBe(10);
    expect(a.withinMargin).toBe(true);
  });

  it("com imposto sobre o preço, o mínimo sem prejuízo sobe", () => {
    // Custo 60, imposto 10%: preço mínimo = 60/0,9 = 66,67.
    const a = analyzeDiscount({ original: 100, costTotal: 60, taxPercent: 10, requestedDiscount: 40 });
    expect(a.profit).toBe(30);
    expect(a.breakEvenPrice).toBe(66.67);
    expect(a.maxDiscount).toBe(33.33);
    expect(a.profitAfter).toBe(-6);
    expect(a.withinMargin).toBe(false);
  });

  it("produto já no prejuízo não tem desconto possível", () => {
    const a = analyzeDiscount({ original: 50, costTotal: 60, taxPercent: 0, requestedDiscount: 5 });
    expect(a.profit).toBe(-10);
    expect(a.maxDiscount).toBe(0);
    expect(a.withinMargin).toBe(false);
  });
});
