// Preço a prazo do fiado com desconto de pontualidade:
// compra de R$ 100 com acréscimo de 25% diluído nos itens = preço a prazo
// R$ 125 registrado no fiado; pagando até o vencimento, volta a R$ 100.
// Atrasado, paga o preço a prazo +
// multa de até 2% (CDC art. 52, §1º) + juros de mora de até 1% ao mês.
export const MAX_LATE_FEE_PERCENT = 2;
export const MAX_MONTHLY_INTEREST_PERCENT = 1;

export type FiadoDue = {
  cashValue: number;
  termPrice: number;
  punctualityDiscount: number;
  daysLate: number;
  lateFee: number;
  interest: number;
  total: number;
  overdue: boolean;
};

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function fiadoDue(input: {
  principal: number;
  punctualityPercent: number;
  dueDate: string;
  graceDays: number;
  lateFeePercent: number;
  dailyInterestPercent: number;
  asOf?: Date;
}): FiadoDue {
  const termPrice = round(input.principal);
  const cashValue = round(termPrice / (1 + input.punctualityPercent / 100));
  const due = new Date(`${input.dueDate}T23:59:59`);
  due.setDate(due.getDate() + input.graceDays);
  const now = input.asOf ?? new Date();
  const daysLate = Math.max(0, Math.ceil((now.getTime() - due.getTime()) / 86400000));
  const overdue = daysLate > 0;
  const feePercent = Math.min(input.lateFeePercent, MAX_LATE_FEE_PERCENT);
  const dailyPercent = Math.min(
    input.dailyInterestPercent,
    MAX_MONTHLY_INTEREST_PERCENT / 30,
  );
  const lateFee = overdue ? round(termPrice * (feePercent / 100)) : 0;
  const interest = overdue ? round(termPrice * (dailyPercent / 100) * daysLate) : 0;
  return {
    cashValue,
    termPrice,
    punctualityDiscount: round(termPrice - cashValue),
    daysLate,
    lateFee,
    interest,
    total: overdue ? round(termPrice + lateFee + interest) : cashValue,
    overdue,
  };
}
