// Cielo Smart/LIO remote Order Manager API (official). Pure helpers shared by server code and tests.
export const CIELO_BASE = { teste: "https://api.cielo.com.br/sandbox-lio/order-management/v1", producao: "https://api.cielo.com.br/order-management/v1" } as const;
export type CieloEnv = keyof typeof CIELO_BASE;
/** Maps the provider's HTTP answer to a connection status; only a real 2xx counts as connected. */
export function cieloStatusFromHttp(code: number): { status: "conectado" | "credenciais_invalidas" | "erro"; detail: string } {
  if (code >= 200 && code < 300) return { status: "conectado", detail: "Credenciais aceitas pela Cielo." };
  if (code === 401) return { status: "credenciais_invalidas", detail: "A Cielo não reconheceu o Client-Id/Access-Token neste ambiente. Credenciais de teste não funcionam em produção." };
  if (code === 403) return { status: "credenciais_invalidas", detail: "A Cielo reconheceu as credenciais, mas ainda não liberou este aplicativo para o código do estabelecimento (EC) em produção." };
  return { status: "erro", detail: `A Cielo respondeu com erro (${code}). Tente novamente em alguns minutos.` };
}

export type CieloOrder = { status?: string; payments?: { amount?: number }[] };
/** Only a PAID order whose confirmed payments cover the charge counts as paid; nothing else approves a sale. */
export function cieloOrderResult(order: CieloOrder, expectedCents: number): "confirmado" | "cancelado" | "aguardando" {
  if (order.status === "CANCELED") return "cancelado";
  const paid = (order.payments ?? []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  return order.status === "PAID" && paid >= expectedCents ? "confirmado" : "aguardando";
}
