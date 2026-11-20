export function calculateProductProfit(input: { monthlyExpenses: number; activeProducts: number; active: boolean; units: number | null; purchaseCost: number | null; taxPercent: number; salePrice: number }) {
  const monthlyShare = input.active && input.activeProducts > 0 ? input.monthlyExpenses / input.activeProducts : 0;
  const overhead = monthlyShare === 0 ? 0 : input.units && input.units > 0 ? monthlyShare / input.units : null;
  const tax = input.salePrice * input.taxPercent / 100;
  const totalCost = input.purchaseCost == null || overhead == null ? null : input.purchaseCost + overhead + tax;
  const profit = totalCost == null ? null : input.salePrice - totalCost;
  const breakEven = input.purchaseCost == null || overhead == null || input.taxPercent >= 100 ? null : Math.ceil((input.purchaseCost + overhead) / (1 - input.taxPercent / 100) * 100 - 1e-8) / 100;
  return { monthlyShare, overhead, tax, totalCost, profit, breakEven, margin: profit == null || input.salePrice <= 0 ? null : profit / input.salePrice * 100 };
}