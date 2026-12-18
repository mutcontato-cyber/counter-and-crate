import { lineTotal, computeChange, type SalePayMethod } from "./pdv";
export type PdvItem = {
  id: string;
  product_id: string;
  code: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount: number;
  sold_by_weight: boolean;
  item_kind?: string;
  unit?: string;
};
export type PdvPayment = { method: SalePayMethod; amount: number; customer_id?: string; due_date?: string; transaction_id?: string };
export type PdvCart = {
  session_id: string;
  company_id: string;
  operator_id: string;
  sale_token: string;
  revision: number;
  items: PdvItem[];
  payments: PdvPayment[];
  discount: number;
  surcharge: number;
  stage: string;
  updated_at: string;
  last_seen_at: string | null;
  commercial_context?: Record<string, unknown>;
};
export const roundMoney = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
// Availability reveals no other operator/session details. Missing rows fail closed.
export function registerIsOccupied(availability: { register_id: string; occupied: boolean }[], id: string) {
  return availability.find((r) => r.register_id === id)?.occupied !== false;
}
export function cartTotals(items: PdvItem[], discount = 0, surcharge = 0) {
  const grossSubtotal = roundMoney(
    items.reduce((sum, item) => sum + lineTotal(item.unit_price, item.quantity), 0),
  );
  const itemDiscounts = roundMoney(items.reduce((sum, item) => sum + item.discount, 0));
  const subtotal = roundMoney(grossSubtotal - itemDiscounts);
  return {
    subtotal,
    grossSubtotal,
    itemDiscounts,
    totalDiscounts: roundMoney(itemDiscounts + discount),
    discount,
    surcharge,
    total: roundMoney(subtotal - discount + surcharge),
    units: items.reduce((sum, item) => sum + item.quantity, 0),
    lines: items.length,
  };
}
export function validQuantity(quantity: number, weight: boolean) {
  return (
    Number.isFinite(quantity) &&
    quantity > 0 &&
    quantity <= 999999 &&
    (weight || Number.isInteger(quantity))
  );
}
export function paymentSummary(total: number, payments: PdvPayment[]) {
  return computeChange(total, payments);
}
export const ACTION_LABELS: Record<string, string> = {
  cancel_sale: "Cancelamento de venda finalizada",
  adjustment: "Ajuste de desconto",
  context: "Dados do atendimento",
  analise: "Solicitação em análise",
  esclarecimento: "Esclarecimento do operador",
  abertura: "Abertura de caixa",
  add: "Produto registrado",
  remove: "Cancelamento de item",
  quantity: "Quantidade alterada",
  price: "Preço alterado",
  clear: "Cancelamento do atendimento",
  discount: "Desconto",
  surcharge: "Acréscimo",
  stage: "Etapa de atendimento",
  payments: "Pagamento registrado",
  venda_finalizada: "Venda finalizada",
  venda_cancelada: "Venda cancelada",
  solicitacao: "Solicitação de autorização",
  aprovacao: "Autorização aprovada",
  recusa: "Autorização recusada",
  fechamento: "Fechamento de caixa",
  close: "Sessão encerrada",
  cash_in: "Suprimento",
  cash_out: "Sangria",
};
export const STAGE_LABELS: Record<string, string> = {
  aguardando: "Aguardando cliente",
  atendimento: "Em atendimento",
  pagamento: "Em pagamento",
  fechado: "Fechado",
};
