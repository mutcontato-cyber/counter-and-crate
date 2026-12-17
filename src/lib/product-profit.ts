/** Expenses are allocated proportionally to each active product's monthly purchase spend (cost × forecast units), so per-unit overhead is proportional to unit cost. */
export function allocationWeight(active: boolean, cost: number | null | undefined, units: number | null | undefined) {
  return active && cost != null && cost > 0 && units != null && units > 0 ? cost * units : 0;
}
export function calculateProductProfit(input: { monthlyExpenses: number; totalWeight: number; active: boolean; units: number | null; purchaseCost: number | null; taxPercent: number; salePrice: number; targetMarginPercent?: number | null }) {
  const weight = allocationWeight(input.active, input.purchaseCost, input.units);
  const sharePercent = input.totalWeight > 0 ? weight / input.totalWeight * 100 : 0;
  const monthlyShare = input.monthlyExpenses * sharePercent / 100;
  const overhead = !input.active ? 0 : input.purchaseCost == null || !input.units || input.units <= 0 ? null : monthlyShare / input.units;
  const tax = input.salePrice * input.taxPercent / 100;
  const totalCost = input.purchaseCost == null || overhead == null ? null : input.purchaseCost + overhead + tax;
  const profit = totalCost == null ? null : input.salePrice - totalCost;
  // Sem rateio de despesas (produto novo), o preço da margem considera só
  // custo + imposto, igual à visão de ganho antes das despesas da loja.
  const priceFor = (margin: number) => input.purchaseCost == null || input.taxPercent + margin >= 100 ? null : Math.ceil((input.purchaseCost + (overhead ?? 0)) / (1 - (input.taxPercent + margin) / 100) * 100 - 1e-8) / 100;
  const m = input.targetMarginPercent;
  // Visão da venda em si, disponível mesmo sem rateio de despesas (produto
  // novo, ainda sem estoque): quanto sobra do preço depois do custo de
  // compra e do imposto, e o markup sobre o custo que o varejo usa no dia a dia.
  const grossProfit = input.purchaseCost == null ? null : input.salePrice - input.purchaseCost - tax;
  return {
    sharePercent, monthlyShare, overhead, tax, totalCost, profit,
    breakEven: priceFor(0),
    suggestedPrice: m == null ? null : priceFor(m),
    margin: profit == null || input.salePrice <= 0 ? null : profit / input.salePrice * 100,
    grossProfit,
    grossMargin: grossProfit == null || input.salePrice <= 0 ? null : grossProfit / input.salePrice * 100,
    markup: input.purchaseCost == null || input.purchaseCost <= 0 ? null : (input.salePrice - input.purchaseCost) / input.purchaseCost * 100,
    monthlyProfit: profit == null || !input.units || input.units <= 0 ? null : profit * input.units,
  };
}
/** Sales forecast = full stock on hand; manual forecast only when there is no stock. */
export function effectiveUnits(stock: number | null | undefined, manual: number | null | undefined) {
  return stock != null && stock > 0 ? stock : manual != null && manual > 0 ? manual : null;
}
export function effectiveTax(usesDefault: boolean, defaultTax: number, productTax: number) {
  return usesDefault ? defaultTax : productTax;
}
