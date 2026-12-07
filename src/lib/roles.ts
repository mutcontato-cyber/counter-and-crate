export type AppRole =
  | "proprietario"
  | "gerente_geral"
  | "operador_caixa"
  | "estoquista"
  | "conferente"
  | "comprador"
  | "financeiro"
  | "contador"
  | "fiscal";

export const ROLE_LABELS: Record<AppRole, string> = {
  proprietario: "Proprietário",
  gerente_geral: "Gerente geral",
  operador_caixa: "Operador de caixa",
  estoquista: "Estoquista",
  conferente: "Conferente",
  comprador: "Comprador",
  financeiro: "Financeiro",
  contador: "Contador",
  fiscal: "Fiscal",
};

export const STAFF_ROLES: AppRole[] = [
  "gerente_geral",
  "operador_caixa",
  "estoquista",
  "conferente",
  "comprador",
  "financeiro",
  "contador",
  "fiscal",
];

export type Capability =
  | "approve"
  | "manage_master"
  | "see_costs"
  | "see_finance"
  | "operate_pos"
  | "count_inventory"
  | "stock_entry"
  | "manage_employees"
  | "see_audit";

// Mirrors the database rules (the database is the source of truth; this only shapes the UI).
const CAPS: Record<AppRole, Capability[]> = {
  proprietario: [
    "approve",
    "manage_master",
    "see_costs",
    "see_finance",
    "operate_pos",
    "count_inventory",
    "stock_entry",
    "manage_employees",
    "see_audit",
  ],
  gerente_geral: ["see_finance", "operate_pos", "count_inventory", "stock_entry"],
  operador_caixa: ["operate_pos"],
  estoquista: ["count_inventory", "stock_entry"],
  conferente: ["count_inventory", "stock_entry"],
  comprador: ["stock_entry"],
  financeiro: ["see_finance"],
  contador: ["see_finance"],
  fiscal: ["operate_pos"],
};

export function can(roles: AppRole[] | undefined, cap: Capability): boolean {
  return (roles ?? []).some((r) => CAPS[r]?.includes(cap));
}
