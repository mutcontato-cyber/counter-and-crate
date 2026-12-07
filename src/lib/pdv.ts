export type PayMethod =
  | "dinheiro"
  | "pix_manual"
  | "debito_manual"
  | "credito_manual"
  | "vale_alimentacao"
  | "vale_refeicao"
  | "outros";
export type CreditPayMethod = "fiado";
export type SalePayMethod = PayMethod | CreditPayMethod;
export const PAY_LABELS: Record<SalePayMethod, string> = {
  dinheiro: "Dinheiro",
  pix_manual: "Pix (manual)",
  debito_manual: "Débito (manual)",
  credito_manual: "Crédito (manual)",
  vale_alimentacao: "Vale-alimentação",
  vale_refeicao: "Vale-refeição",
  outros: "Outros",
  fiado: "Fiado com vencimento",
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function lineTotal(price: number, qty: number) {
  return r2(price * qty);
}

export function computeChange(total: number, payments: { method: SalePayMethod; amount: number }[]) {
  const paid = r2(payments.reduce((s, p) => s + p.amount, 0));
  const cash = r2(
    payments.filter((p) => p.method === "dinheiro").reduce((s, p) => s + p.amount, 0),
  );
  const missing = r2(Math.max(0, total - paid));
  const change = r2(Math.max(0, paid - total));
  const credit = payments.some(p => p.method === "fiado");
  const valid = missing === 0 && change <= cash && (!credit || r2(paid - cash) <= total);
  return { paid, missing, change, valid };
}

export function cashDifference(declared: number, expected: number) {
  return r2(declared - expected);
}
