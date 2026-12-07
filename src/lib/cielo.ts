// Cielo Smart/LIO remote Order Manager API (official). Pure helpers shared by server code and tests.
export const CIELO_BASE = { teste: "https://api.cielo.com.br/sandbox-lio/order-management/v1", producao: "https://api.cielo.com.br/order-management/v1" } as const;
export type CieloEnv = keyof typeof CIELO_BASE;
/** Maps the provider's HTTP answer to a connection status; only a real 2xx counts as connected. */
export function cieloStatusFromHttp(code: number): { status: "conectado" | "credenciais_invalidas" | "erro"; detail: string } {
  if (code >= 200 && code < 300) return { status: "conectado", detail: "Credenciais aceitas pela Cielo." };
  if (code === 401 || code === 403) return { status: "credenciais_invalidas", detail: "A Cielo recusou o Client-Id, o Access-Token ou o código do estabelecimento." };
  return { status: "erro", detail: `A Cielo respondeu com erro (${code}). Tente novamente em alguns minutos.` };
}
