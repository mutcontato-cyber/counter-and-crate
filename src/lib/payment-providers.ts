// Catalog of institutions the company can register. No capability is assumed:
// each adapter declares what it really supports once its official integration exists.
export type ProviderId = "mercadopago" | "pagbank" | "stone" | "cielo" | "rede" | "getnet" | "asaas" | "pagarme" | "efi" | "outro";
export type PayModality = "pix" | "debito" | "credito" | "credito_parcelado" | "tef" | "link";
export const MODALITY_LABELS: Record<PayModality, string> = { pix: "PIX", debito: "Débito", credito: "Crédito à vista", credito_parcelado: "Crédito parcelado", tef: "TEF / terminal", link: "Link de pagamento" };
export type ProviderAdapter = { id: ProviderId; name: string; initials: string; integration: "em_preparacao"; supported: PayModality[] };
export const PROVIDERS: ProviderAdapter[] = [
  ["mercadopago", "Mercado Pago", "MP"], ["pagbank", "PagBank", "PB"], ["stone", "Stone", "ST"], ["cielo", "Cielo", "CI"], ["rede", "Rede", "RE"],
  ["getnet", "Getnet", "GN"], ["asaas", "Asaas", "AS"], ["pagarme", "Pagar.me", "PG"], ["efi", "Efí Bank", "EF"], ["outro", "Outro provedor", "+"],
].map(([id, name, initials]) => ({ id: id as ProviderId, name: name!, initials: initials!, integration: "em_preparacao" as const, supported: [] }));
export const STATUS_LABELS: Record<string, string> = { aguardando: "Aguardando configuração", conectado: "Conectado", erro: "Erro de conexão", credenciais_invalidas: "Credenciais inválidas", desconectado: "Desconectado" };
export type CheckoutAccount = { id: string; status: string; active: boolean; methods: string[]; is_default: boolean };
/** Institutions an operator may pick: verified, active, offering the modality and allowed for them (no allow-list = everyone). */
export function checkoutAccounts<T extends CheckoutAccount>(accounts: T[], modality: PayModality, access: { account_id: string; user_id: string }[], userId: string, supervisor: boolean) {
  return accounts
    .filter(a => a.status === "conectado" && a.active && a.methods.includes(modality))
    .filter(a => { const list = access.filter(x => x.account_id === a.id); return supervisor || !list.length || list.some(x => x.user_id === userId); })
    .sort((a, b) => Number(b.is_default) - Number(a.is_default));
}
export function feeFor(percent: number, fixed: number, amount: number) { const fee = Math.round((amount * percent / 100 + fixed) * 100) / 100; return { fee, net: Math.round((amount - fee) * 100) / 100 }; }
