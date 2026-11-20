import { expect, it } from 'vitest';
import { calculateProductProfit, allocationWeight } from './product-profit';
// two products: A cost 10 × 100 un = 1000, B cost 30 × 100 un = 3000 → total 4000
const base = { monthlyExpenses: 400, totalWeight: 4000, active: true, units: 100, purchaseCost: 10, taxPercent: 10, salePrice: 20 };
it('allocates expenses proportionally to purchase cost', () => {
  expect(calculateProductProfit(base).monthlyShare).toBe(100);
  expect(calculateProductProfit({ ...base, purchaseCost: 30 }).monthlyShare).toBe(300);
});
it('computes per-unit overhead, tax and profit', () => { expect(calculateProductProfit(base)).toMatchObject({ overhead: 1, tax: 2, totalCost: 13, profit: 7, margin: 35, breakEven: 12.23 }); });
it('suggests a price for the product own target margin', () => { expect(calculateProductProfit({ ...base, targetMarginPercent: 20 }).suggestedPrice).toBe(15.72); });
it('shows loss when price does not cover costs', () => { expect(calculateProductProfit({ ...base, salePrice: 10 }).profit).toBe(-2); });
it('does not invent quantity or cost', () => { expect(calculateProductProfit({ ...base, units: null }).profit).toBeNull(); expect(calculateProductProfit({ ...base, purchaseCost: null }).profit).toBeNull(); });
it('inactive products receive no allocation', () => { expect(allocationWeight(false, 10, 100)).toBe(0); expect(calculateProductProfit({ ...base, active: false }).monthlyShare).toBe(0); });
it('handles tax plus margin of 100 percent', () => { expect(calculateProductProfit({ ...base, taxPercent: 100 }).breakEven).toBeNull(); expect(calculateProductProfit({ ...base, targetMarginPercent: 90 }).suggestedPrice).toBeNull(); });
import { effectiveUnits, effectiveTax } from './product-profit';
it('uses the full stock as the sales quantity', () => { expect(effectiveUnits(250, 40)).toBe(250); expect(effectiveUnits(0, 40)).toBe(40); expect(effectiveUnits(0, null)).toBeNull(); });
it('uses the company default tax unless the product has its own', () => { expect(effectiveTax(true, 8, 12)).toBe(8); expect(effectiveTax(false, 8, 12)).toBe(12); });
