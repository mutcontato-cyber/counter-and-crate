import { expect, it } from 'vitest';
import { calculateProductProfit } from './product-profit';
const base = { monthlyExpenses: 10000, activeProducts: 100, active: true, units: 100, purchaseCost: 10, taxPercent: 10, salePrice: 20 };
it('divides monthly recurring expenses equally between 100 products', () => { expect(calculateProductProfit(base).monthlyShare).toBe(100); });
it('computes per-unit overhead, sales tax and profit independently', () => { expect(calculateProductProfit(base)).toMatchObject({ overhead: 1, tax: 2, totalCost: 13, profit: 7, margin: 35, breakEven: 12.23 }); });
it('shows loss when the desired selling price does not cover costs', () => { expect(calculateProductProfit({ ...base, salePrice: 10 }).profit).toBe(-2); });
it('does not invent a sales quantity or purchase cost', () => { expect(calculateProductProfit({ ...base, units: null }).profit).toBeNull(); expect(calculateProductProfit({ ...base, purchaseCost: null }).profit).toBeNull(); });
it('does not allocate expenses to inactive products', () => { expect(calculateProductProfit({ ...base, active: false }).monthlyShare).toBe(0); });
it('handles 100 percent tax without an infinite minimum price', () => { expect(calculateProductProfit({ ...base, taxPercent: 100 }).breakEven).toBeNull(); });