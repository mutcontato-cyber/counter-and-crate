/** Expenses are allocated proportionally to each active product's monthly purchase spend (cost × forecast units), so per-unit overhead is proportional to unit cost. */
export function allocationWeight(active: boolean, cost: number | null | undefined, units: number | null | undefined) {
  return active && cost != null && cost > 0 && units != null && units > 0 ? cost * units : 0;
}

/**
 * Peso do produto no rateio automático: valor mensal estimado
 * (custo × quantidade). Sem quantidade conhecida, vale o custo unitário,
 * para o produto não ficar com 0% só por ainda não ter estoque/venda.
 */
export function productValueWeight(active: boolean, cost: number | null | undefined, units: number | null | undefined) {
  if (!active || cost == null || cost <= 0) return 0;
  return cost * (units != null && units > 0 ? units : 1);
}

/**
 * Percentual de rateio dos custos fixos de cada produto.
 * Quem tem percentual manual fica com ele; o que sobra de 100% é dividido
 * entre os demais conforme o valor de cada um (custo × quantidade) — ou em
 * partes iguais quando nenhum tem valor. Ex.: 10 produtos, um com 50% e
 * outro com 25% manuais, os 8 restantes dividem os 25% que sobraram.
 */
export function expenseShares(
  weights: Map<string, number>,
  manualShares: Map<string, number>,
): Map<string, number> {
  const shares = new Map<string, number>();
  let manualTotal = 0;
  for (const id of weights.keys()) {
    const manual = manualShares.get(id);
    if (manual != null && Number.isFinite(manual) && manual >= 0) {
      const clamped = Math.min(100, manual);
      shares.set(id, clamped);
      manualTotal += clamped;
    }
  }
  const remaining = Math.max(0, 100 - manualTotal);
  const automatic = [...weights.keys()].filter((id) => !shares.has(id));
  const automaticWeight = automatic.reduce((sum, id) => sum + (weights.get(id) ?? 0), 0);
  for (const id of automatic) {
    shares.set(
      id,
      automaticWeight > 0
        ? (remaining * (weights.get(id) ?? 0)) / automaticWeight
        : automatic.length
          ? remaining / automatic.length
          : 0,
    );
  }
  return shares;
}

export function calculateProductProfit(input: {
  monthlyExpenses: number;
  totalWeight: number;
  active: boolean;
  units: number | null;
  purchaseCost: number | null;
  taxPercent: number;
  salePrice: number;
  targetMarginPercent?: number | null;
  /** Percentual de rateio dos custos fixos já resolvido (manual ou automático). */
  sharePercentOverride?: number | null;
}) {
  const weight = allocationWeight(input.active, input.purchaseCost, input.units);
  const sharePercent =
    input.sharePercentOverride != null
      ? Math.min(100, Math.max(0, input.sharePercentOverride))
      : input.totalWeight > 0
        ? (weight / input.totalWeight) * 100
        : 0;
  const monthlyShare = (input.monthlyExpenses * sharePercent) / 100;
  const tax = (input.salePrice * input.taxPercent) / 100;
  const grossProfitValue =
    input.purchaseCost == null ? null : input.salePrice - input.purchaseCost - tax;
  // Contribuição por venda: o percentual de participação incide sobre o
  // lucro bruto de cada item vendido (ex.: lucro de R$ 4,00 com 50% manual
  // = R$ 2,00 pagando a despesa fixa e R$ 2,00 de sobra). Não depende de
  // estoque nem de previsão de vendas. O rateio é análise gerencial: nunca
  // entra na formação do preço de venda.
  const overhead =
    !input.active
      ? 0
      : grossProfitValue == null
        ? null
        : grossProfitValue > 0
          ? (grossProfitValue * sharePercent) / 100
          : 0;
  const totalCost = input.purchaseCost == null ? null : input.purchaseCost + tax;
  const profit =
    grossProfitValue == null || overhead == null ? null : grossProfitValue - overhead;
  const priceFor = (margin: number) =>
    input.purchaseCost == null || input.taxPercent + margin >= 100
      ? null
      : Math.ceil(
          (input.purchaseCost / (1 - (input.taxPercent + margin) / 100)) * 100 - 1e-8,
        ) / 100;
  const m = input.targetMarginPercent;
  // Visão da venda em si, disponível mesmo sem rateio de despesas (produto
  // novo, ainda sem estoque): quanto sobra do preço depois do custo de
  // compra e do imposto, e o markup sobre o custo que o varejo usa no dia a dia.
  const grossProfit = grossProfitValue;
  return {
    sharePercent,
    monthlyShare,
    overhead,
    tax,
    totalCost,
    profit,
    breakEven: priceFor(0),
    suggestedPrice: m == null ? null : priceFor(m),
    // Margem de lucro sobre o preço, antes da contribuição aos custos fixos.
    margin:
      grossProfit == null || input.salePrice <= 0 ? null : (grossProfit / input.salePrice) * 100,
    contributionPerUnit: overhead,
    resultAfterFixedCosts: profit,
    grossProfit,
    grossMargin:
      grossProfit == null || input.salePrice <= 0 ? null : (grossProfit / input.salePrice) * 100,
    markup:
      input.purchaseCost == null || input.purchaseCost <= 0
        ? null
        : ((input.salePrice - input.purchaseCost) / input.purchaseCost) * 100,
    monthlyProfit:
      profit == null || !input.units || input.units <= 0 ? null : profit * input.units,
  };
}
/** Sales forecast = full stock on hand; manual forecast only when there is no stock. */
export function effectiveUnits(stock: number | null | undefined, manual: number | null | undefined) {
  return stock != null && stock > 0 ? stock : manual != null && manual > 0 ? manual : null;
}
export function effectiveTax(usesDefault: boolean, defaultTax: number, productTax: number) {
  return usesDefault ? defaultTax : productTax;
}
