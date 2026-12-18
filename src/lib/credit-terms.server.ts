import type { BridgeContext } from "./cloud-bridge.server";
import { fiadoDue } from "./credit-terms";
import { applyFiadoPricesInput, registerFiadoTermsInput, settleFiadoInput } from "./credit-terms.inputs";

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

/** Dilui o acréscimo do fiado no preço de cada item do carrinho aberto. */
export async function applyFiadoPricesOperation({
  data,
  context,
}: {
  data: ReturnType<typeof applyFiadoPricesInput>;
  context: BridgeContext;
}) {
  const db = await admin();
  const { data: session } = await db
    .from("cash_sessions")
    .select("*")
    .eq("id", data.sessionId)
    .eq("company_id", data.companyId)
    .maybeSingle();
  if (!session) throw new Error("Caixa não encontrado");
  const { data: roles } = await db
    .from("user_roles")
    .select("role")
    .eq("company_id", data.companyId)
    .eq("user_id", context.userId);
  const supervisor = (roles ?? []).some((r) =>
    ["proprietario", "gerente_geral", "fiscal"].includes(r.role),
  );
  if (session.operator_id !== context.userId && !supervisor)
    throw new Error("Sem permissão neste caixa");
  const { data: cart } = await db
    .from("pdv_carts")
    .select("*")
    .eq("session_id", data.sessionId)
    .maybeSingle();
  if (!cart) throw new Error("Atendimento não encontrado");
  const contextData =
    cart.commercial_context && typeof cart.commercial_context === "object"
      ? (cart.commercial_context as Record<string, unknown>)
      : {};
  if (contextData["fiado_percent"]) throw new Error("Preço a prazo já aplicado neste atendimento");
  const items = Array.isArray(cart.items) ? (cart.items as Record<string, unknown>[]) : [];
  if (!items.length) throw new Error("Adicione os produtos antes de aplicar o preço a prazo");
  const factor = 1 + data.percent / 100;
  const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const nextItems = items.map((item) => {
    const original = Number(item["unit_price"] ?? 0);
    return {
      ...item,
      original_unit_price: original,
      unit_price: round(original * factor),
    };
  });
  const { error } = await db
    .from("pdv_carts")
    .update({
      items: nextItems as never,
      commercial_context: { ...contextData, fiado_percent: data.percent } as never,
      revision: Number(cart.revision ?? 0) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("session_id", data.sessionId);
  if (error) throw new Error(error.message);
  return { ok: true, percent: data.percent };
}
