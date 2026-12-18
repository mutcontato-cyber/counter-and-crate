import type { Tables } from "@/integrations/supabase/types";
import type { AppRole } from "./roles";
export const FEATURES = {
  products: "Produtos",
  services: "Serviços",
  barcode: "Código de barras",
  weight: "Produtos por peso",
  customers: "Clientes / pacientes",
  professionals: "Profissionais",
  vehicles: "Veículos",
  pets: "Animais",
  appointments: "Agendamento",
  work_orders: "Ordens de serviço",
  materials: "Materiais e mão de obra",
  beverages: "Bebidas e embalagens",
  procedures: "Procedimentos",
};
export type Feature = keyof typeof FEATURES;
export const LABELS = {
  operation: "Nova operação",
  catalog: "Catálogo",
  cart: "Itens da operação",
  finish: "Finalização",
  total: "Total",
  customer: "Cliente",
};
export type BusinessLabels = Record<keyof typeof LABELS, string>;
export type Business = {
  segment: string;
  features: Record<Feature, boolean>;
  labels: BusinessLabels;
};
const baseFeatures = Object.fromEntries(
  Object.keys(FEATURES).map((k) => [k, ["products", "barcode", "weight", "customers"].includes(k)]),
) as Record<Feature, boolean>;
export const DEFAULT_BUSINESS: Business = {
  segment: "Mercadinho",
  features: baseFeatures,
  labels: {
    operation: "Nova venda",
    catalog: "Produtos",
    cart: "Carrinho",
    finish: "Finalizar compra",
    total: "Total da compra",
    customer: "Cliente",
  },
};
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
export function resolveBusiness(
  segment?: Tables<"business_segments">,
  profile?: Tables<"company_business_profiles"> | null,
): Business {
  const f = { ...baseFeatures };
  const labels = { ...DEFAULT_BUSINESS.labels };
  for (const input of [record(segment?.features), record(profile?.feature_overrides)])
    for (const key of Object.keys(FEATURES) as Feature[])
      if (typeof input[key] === "boolean") f[key] = input[key];
  for (const input of [record(segment?.labels), record(profile?.label_overrides)])
    for (const key of Object.keys(LABELS) as (keyof BusinessLabels)[])
      if (typeof input[key] === "string" && input[key].trim()) labels[key] = input[key];
  // Clientes é obrigatório: fiado e cadastro de cliente dependem dele.
  f.customers = true;
  return {
    segment:
      profile?.segment_id === "personalizado"
        ? (profile.custom_name ?? "Personalizado")
        : (segment?.name ?? "Mercadinho"),
    features: f,
    labels,
  };
}
export const ACTIVE_REQUEST_STATUSES = ["pendente", "em_analise"];
export const ADJUSTMENT_TYPES = {
  percent: "Aplicar desconto percentual",
  fixed: "Aplicar desconto em valor fixo",
  price: "Corrigir preço",
  promotion: "Aplicar promoção não reconhecida",
  manual: "Ajustar valor manualmente",
  other: "Outro motivo",
};
export function adjustmentValue(original: number, type: string, value: number) {
  if (
    !Number.isFinite(original) ||
    !Number.isFinite(value) ||
    original < 0 ||
    value < 0 ||
    value > 99999999
  )
    throw new Error("Valor inválido");
  if (type === "percent" && value > 100) throw new Error("Percentual inválido");
  if (!Object.hasOwn(ADJUSTMENT_TYPES, type)) throw new Error("Tipo de ajuste inválido");
  const final =
    Math.round(
      (type === "percent"
        ? original * (1 - value / 100)
        : type === "fixed"
          ? original - value
          : value) * 100,
    ) / 100;
  if (final < 0 || final > original)
    throw new Error("Valor final deve ficar entre zero e o valor original");
  return final;
}
export const AUTH_ACTIONS = {
  adjustment: "Ajustes de desconto",
  discount: "Desconto do atendimento",
  price: "Correção de preço",
  quantity: "Quantidade",
  remove: "Cancelamento de item",
  clear: "Cancelamento do atendimento",
  surcharge: "Acréscimo",
  cancel_sale: "Cancelamento de venda finalizada",
};
export function canAuthorize(
  roles: AppRole[],
  permissions: Tables<"pdv_role_permissions">[],
  action: string,
) {
  return (
    roles.includes("proprietario") ||
    roles.some(
      (role) =>
        (role === "gerente_geral" || role === "fiscal") &&
        (permissions.find((p) => p.role === role && p.action === action)?.allowed ??
          (role === "gerente_geral" || ["discount", "adjustment", "price"].includes(action))),
    )
  );
}
export const RECORD_KINDS = {
  customer: { label: "Clientes", feature: "customers" },
  professional: { label: "Profissionais", feature: "professionals" },
  vehicle: { label: "Veículos", feature: "vehicles" },
  pet: { label: "Animais", feature: "pets" },
  appointment: { label: "Agendamentos", feature: "appointments" },
  work_order: { label: "Ordens de serviço", feature: "work_orders" },
} as const;
export type RecordKind = keyof typeof RECORD_KINDS;
export function serviceMovesStock(kind: string) {
  return kind !== "service";
}
export function appointmentOverlap(
  start: string,
  end: string,
  otherStart: string,
  otherEnd: string,
) {
  return new Date(start) < new Date(otherEnd) && new Date(end) > new Date(otherStart);
}
