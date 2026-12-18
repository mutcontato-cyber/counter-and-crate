/**
 * Análise de margem de um desconto solicitado no caixa, para o
 * administrador decidir a autorização: quanto o produto vale, quanto
 * lucra por venda e até quantos reais de desconto cabem sem prejuízo.
 * O imposto incide sobre o preço de venda (mesma regra da precificação),
 * então o preço mínimo sem prejuízo é custo / (1 - imposto%).
 */
export type DiscountAnalysis = {
  /** Valor atual da linha/atendimento antes do desconto pedido. */
  original: number;
  /** Custo total dos produtos envolvidos. */
  costTotal: number;
  taxPercent: number;
  /** Lucro bruto da venda no valor atual (preço - imposto - custo). */
  profit: number;
  /** Margem sobre o preço atual, em %. */
  marginPercent: number;
  /** Preço final mínimo para não sair no prejuízo. */
  breakEvenPrice: number;
  /** Maior desconto possível sem prejuízo (nunca negativo). */
  maxDiscount: number;
  maxDiscountPercent: number;
  /** Desconto que o operador pediu. */
  requestedDiscount: number;
  /** Lucro se o desconto pedido for aprovado. */
  profitAfter: number;
  /** true se o desconto pedido ainda deixa lucro (ou zero). */
  withinMargin: boolean;
};

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function analyzeDiscount(input: {
  original: number;
  costTotal: number;
  taxPercent: number;
  requestedDiscount: number;
}): DiscountAnalysis {
  const original = Math.max(0, input.original);
  const costTotal = Math.max(0, input.costTotal);
  const taxPercent = Math.min(99.99, Math.max(0, input.taxPercent));
  const taxRate = taxPercent / 100;
  const profit = round2(original * (1 - taxRate) - costTotal);
  const breakEvenPrice = round2(costTotal / (1 - taxRate));
  const maxDiscount = round2(Math.max(0, original - breakEvenPrice));
  const requestedDiscount = round2(Math.max(0, input.requestedDiscount));
  const finalPrice = Math.max(0, original - requestedDiscount);
  const profitAfter = round2(finalPrice * (1 - taxRate) - costTotal);
  return {
    original: round2(original),
    costTotal: round2(costTotal),
    taxPercent,
    profit,
    marginPercent: original > 0 ? round2((profit / original) * 100) : 0,
    breakEvenPrice,
    maxDiscount,
    maxDiscountPercent: original > 0 ? round2((maxDiscount / original) * 100) : 0,
    requestedDiscount,
    profitAfter,
    withinMargin: profitAfter >= 0,
  };
}
