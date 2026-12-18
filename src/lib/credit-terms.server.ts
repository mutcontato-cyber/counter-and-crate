import type { BridgeContext } from "./cloud-bridge.server";
import { fiadoDue } from "./credit-terms";
import { registerFiadoTermsInput, settleFiadoInput } from "./credit-terms.inputs";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function loadOverrides(companyId: string) {
  const db = await admin();
  const { data } = await db
    .from("company_business_profiles")
    .select("feature_overrides")
    .eq("company_id", companyId)
    .maybeSingle();
  return data?.feature_overrides && typeof data.feature_overrides === "object"
    ? (data.feature_overrides as Record<string, unknown>)
    : {};
}

async function saveOverrides(companyId: string, overrides: Record<string, unknown>) {
  const db = await admin();
  const { error } = await db
    .from("company_business_profiles")
    .update({ feature_overrides: overrides as never })
    .eq("company_id", companyId);
  if (error) throw new Error(error.message);
}

/** Registra o preço a prazo/desconto de pontualidade da venda fiada recém-finalizada. */
export async function registerFiadoTermsOperation({
  data,
  context,
}: {
  data: ReturnType<typeof registerFiadoTermsInput>;
  context: BridgeContext;
}) {
  void context;
  const db = await admin();
  const { data: debt } = await db
    .from("credit_receivables")
    .select("id")
    .eq("company_id", data.companyId)
    .eq("sale_id", data.saleId)
    .maybeSingle();
  if (!debt) return { ok: true, registered: false };
  const overrides = await loadOverrides(data.companyId);
  const terms =
    overrides["credit_punctuality"] && typeof overrides["credit_punctuality"] === "object"
      ? (overrides["credit_punctuality"] as Record<string, unknown>)
      : {};
  terms[debt.id] = { percent: data.punctualityPercent };
  await saveOverrides(data.companyId, { ...overrides, credit_punctuality: terms });
  return { ok: true, registered: true };
}

/** Baixa do fiado pelo valor devido hoje (pontualidade ou preço a prazo + multa/juros). */
export async function settleFiadoOperation({
  data,
  context,
}: {
  data: ReturnType<typeof settleFiadoInput>;
  context: BridgeContext;
}) {
  const db = await admin();
  const { data: roles } = await db
    .from("user_roles")
    .select("role")
    .eq("company_id", data.companyId)
    .eq("user_id", context.userId);
  if (!(roles ?? []).some((r) => ["proprietario", "gerente_geral", "fiscal"].includes(r.role)))
    throw new Error("Sem permissão para baixar fiado");
  const { data: debt } = await db
    .from("credit_receivables")
    .select("*")
    .eq("company_id", data.companyId)
    .eq("id", data.debtId)
    .maybeSingle();
  if (!debt) throw new Error("Fiado não encontrado");
  if (debt.status !== "aberto") throw new Error("Este fiado já foi baixado");
  const overrides = await loadOverrides(data.companyId);
  const terms =
    overrides["credit_punctuality"] && typeof overrides["credit_punctuality"] === "object"
      ? (overrides["credit_punctuality"] as Record<string, { percent?: number }>)
      : {};
  const percent = Number(terms[debt.id]?.percent ?? 0);
  const due = fiadoDue({
    principal: Number(debt.principal),
    punctualityPercent: percent,
    dueDate: debt.due_date,
    graceDays: Number(debt.grace_days ?? 0),
    lateFeePercent: Number(debt.late_fee_percent ?? 0),
    dailyInterestPercent: Number(debt.daily_interest_percent ?? 0),
  });
  const { error: receiptError } = await db.from("credit_receipts").insert({
    company_id: data.companyId,
    debt_id: debt.id,
    principal: due.cashValue,
    interest: due.interest,
    late_fee: Math.round((due.total - due.cashValue - due.interest) * 100) / 100,
    total: due.total,
    method: data.method,
    note: data.note,
    received_by: context.userId,
  });
  if (receiptError) throw new Error(receiptError.message);
  const { error } = await db
    .from("credit_receivables")
    .update({ status: "pago", paid_total: due.total, paid_at: new Date().toISOString() })
    .eq("id", debt.id);
  if (error) throw new Error(error.message);
  return { ok: true, total: due.total, overdue: due.overdue };
}
