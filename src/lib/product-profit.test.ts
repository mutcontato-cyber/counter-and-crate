import { expect, it } from 'vitest';
import { calculateProductProfit, allocationWeight } from './product-profit';
// two products: A cost 10 × 100 un = 1000, B cost 30 × 100 un = 3000 → total 4000
const base = { monthlyExpenses: 400, totalWeight: 4000, active: true, units: 100, purchaseCost: 10, taxPercent: 10, salePrice: 20 };
it('defaults every product to 2.5 percent fixed cost', () => {
  expect(calculateProductProfit(base).sharePercent).toBe(2.5);
  expect(calculateProductProfit(base).monthlyShare).toBe(10);
  expect(calculateProductProfit({ ...base, purchaseCost: 30 }).sharePercent).toBe(2.5);
});
it('computes per-unit overhead, tax and profit', () => { expect(calculateProductProfit(base)).toMatchObject({ overhead: 0.2, tax: 2, totalCost: 12, profit: 7.8, grossProfit: 8, margin: 40, breakEven: 11.12 }); }); // 2,5% do lucro bruto de 8 = 0,20 por venda
it('suggests a price for the product own target margin', () => { expect(calculateProductProfit({ ...base, targetMarginPercent: 20 }).suggestedPrice).toBe(14.29); }); // rateio não entra no preço
it('shows loss when price does not cover costs', () => { expect(calculateProductProfit({ ...base, salePrice: 10 }).profit).toBe(-1); });
it('contribution per sale needs no stock or forecast', () => { expect(calculateProductProfit({ ...base, units: null, sharePercentOverride: 25 }).profit).toBe(6); expect(calculateProductProfit({ ...base, purchaseCost: null }).profit).toBeNull(); });
it('inactive products receive no allocation', () => { expect(allocationWeight(false, 10, 100)).toBe(0); expect(calculateProductProfit({ ...base, active: false }).monthlyShare).toBe(0); });
it('handles tax plus margin of 100 percent', () => { expect(calculateProductProfit({ ...base, taxPercent: 100 }).breakEven).toBeNull(); expect(calculateProductProfit({ ...base, targetMarginPercent: 90 }).suggestedPrice).toBeNull(); });
import { effectiveUnits, effectiveTax } from './product-profit';
it('uses the full stock as the sales quantity', () => { expect(effectiveUnits(250, 40)).toBe(250); expect(effectiveUnits(0, 40)).toBe(40); expect(effectiveUnits(0, null)).toBeNull(); });
it('uses the company default tax unless the product has its own', () => { expect(effectiveTax(true, 8, 12)).toBe(8); expect(effectiveTax(false, 8, 12)).toBe(12); });

it('shows the sale itself even without expense allocation', () => {
  const r = calculateProductProfit({ ...base, units: null, sharePercentOverride: 25 });
  expect(r.profit).toBe(6);
  expect(r.grossProfit).toBe(8); // 20 - 10 custo - 2 imposto
  expect(r.grossMargin).toBe(40);
  expect(r.markup).toBe(100); // preço é o dobro do custo
});
it('projects monthly profit from the units considered', () => {
  expect(calculateProductProfit(base).monthlyProfit).toBe(780);
});

it('prices from the margin even without expense allocation', () => {
  const r = calculateProductProfit({ ...base, units: null, targetMarginPercent: 20 });
  expect(r.suggestedPrice).toBe(14.29); // 10 / (1 - 10% imposto - 20% margem)
  expect(r.breakEven).toBe(11.12); // 10 / (1 - 10% imposto)
});

import { expenseShares } from './product-profit';
it('manual shares take their percent and the rest stays at the 2.5 default', () => {
  const weights = new Map(Array.from({ length: 10 }, (_, i) => [`p${i}`, 100]));
  const shares = expenseShares(weights, new Map([['p0', 50], ['p1', 25]]));
  expect(shares.get('p0')).toBe(50);
  expect(shares.get('p1')).toBe(25);
  expect(shares.get('p2')).toBe(2.5);
  expect(shares.get('p9')).toBe(2.5);
});
it('default share is 2.5 regardless of product value', () => {
  const shares = expenseShares(new Map([['a', 300], ['b', 100]]), new Map());
  expect(shares.get('a')).toBe(2.5);
  expect(shares.get('b')).toBe(2.5);
});
it('uses the resolved share percent in the profit calculation', () => {
  const r = calculateProductProfit({ ...base, sharePercentOverride: 50 });
  expect(r.sharePercent).toBe(50);
  expect(r.monthlyShare).toBe(200);
  expect(r.overhead).toBe(4); // 50% do lucro bruto de 8
});

it('forms the price from cost, tax and margin only (spec example)', () => {
  const r = calculateProductProfit({ ...base, taxPercent: 0, targetMarginPercent: 20, salePrice: 12.5 });
  expect(r.suggestedPrice).toBe(12.5);
  expect(r.grossProfit).toBe(2.5);
  expect(r.margin).toBe(20);
});
it('zero percent manual stays out of the allocation', () => {
  const shares = expenseShares(new Map([['a', 100], ['b', 100]]), new Map([['a', 0]]));
  expect(shares.get('a')).toBe(0);
  expect(shares.get('b')).toBe(2.5);
});

it('one sale pays the share percent of its gross profit (owner example)', () => {
  const r = calculateProductProfit({ ...base, purchaseCost: 20, taxPercent: 4, salePrice: 25, sharePercentOverride: 50 });
  expect(r.grossProfit).toBe(4);
  expect(r.contributionPerUnit).toBe(2);
  expect(r.resultAfterFixedCosts).toBe(2);
});
