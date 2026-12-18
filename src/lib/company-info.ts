// Dados da empresa exibidos no cupom/comprovante. Ficam em
// company_business_profiles.feature_overrides.company_info (sem coluna própria
// por enquanto); quem grava feature_overrides deve preservar chaves desconhecidas.
export type CompanyInfo = {
  tradeName?: string;
  address?: string;
  number?: string;
  district?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  email?: string;
  stateRegistration?: string;
};

export function parseCompanyInfo(overrides: unknown): CompanyInfo {
  if (!overrides || typeof overrides !== "object") return {};
  const info = (overrides as Record<string, unknown>)["company_info"];
  if (!info || typeof info !== "object") return {};
  const out: CompanyInfo = {};
  for (const key of [
    "tradeName",
    "address",
    "number",
    "district",
    "city",
    "state",
    "zip",
    "phone",
    "email",
    "stateRegistration",
  ] as const) {
    const value = (info as Record<string, unknown>)[key];
    if (typeof value === "string" && value.trim()) out[key] = value.trim();
  }
  return out;
}

export function companyAddressLine(info: CompanyInfo, storeAddress?: string | null): string {
  const street = [info.address, info.number].filter(Boolean).join(", ");
  const parts = [
    street || storeAddress || "",
    info.district ?? "",
    [info.city, info.state].filter(Boolean).join("/"),
    info.zip ? `CEP ${info.zip}` : "",
  ].filter(Boolean);
  return parts.join(" · ");
}
