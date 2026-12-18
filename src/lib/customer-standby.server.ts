import type { BridgeContext } from "./cloud-bridge.server";
import { randomPassword } from "./login-id";
import {
  createCustomerAccountInput,
  listParkedSalesInput,
  parkSaleInput,
  restoreParkedSaleInput,
} from "./customer-standby.inputs";

type ParkedSale = {
  id: string;
  sessionId: string;
  operatorId: string;
  label: string;
  needsCustomer: boolean;
  customerName: string;
  resolvedCustomerId: string | null;
  parkedAt: string;
  saleToken: string;
  items: unknown[];
  payments: unknown[];
  discount: number;
  surcharge: number;
  commercialContext: Record<string, unknown>;
  total: number;
};

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function rolesOf(companyId: string, userId: string) {
  const db = await admin();
  const { data } = await db
    .from("user_roles")
    .select("role")
    .eq("company_id", companyId)
    .eq("user_id", userId);
  return (data ?? []).map((r) => r.role);
}
const isSupervisor = (roles: string[]) =>
  roles.some((r) => ["proprietario", "gerente_geral", "fiscal"].includes(r));

async function loadParked(companyId: string): Promise<{ parked: ParkedSale[]; overrides: Record<string, unknown> }> {
  const db = await admin();
  const { data } = await db
    .from("company_business_profiles")
    .select("feature_overrides")
    .eq("company_id", companyId)
    .maybeSingle();
  const overrides =
    data?.feature_overrides && typeof data.feature_overrides === "object"
      ? (data.feature_overrides as Record<string, unknown>)
      : {};
  const parked = Array.isArray(overrides["parked_sales"])
    ? (overrides["parked_sales"] as ParkedSale[])
    : [];
  return { parked, overrides };
}

async function saveParked(companyId: string, overrides: Record<string, unknown>, parked: ParkedSale[]) {
  const db = await admin();
  const { error } = await db
    .from("company_business_profiles")
    .update({ feature_overrides: { ...overrides, parked_sales: parked } as never })
    .eq("company_id", companyId);
  if (error) throw new Error(error.message);
}

async function loadCart(companyId: string, sessionId: string) {
  const db = await admin();
  const { data: session } = await db
    .from("cash_sessions")
    .select("id, operator_id, status")
    .eq("id", sessionId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (!session) throw new Error("Caixa não encontrado");
  const { data: cart } = await db
    .from("pdv_carts")
    .select("*")
    .eq("session_id", sessionId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (!cart) throw new Error("Atendimento não encontrado neste caixa");
  return { session, cart };
}

function cartTotal(cart: { items: unknown; discount: number | null; surcharge: number | null }) {
  const items = (Array.isArray(cart.items) ? cart.items : []) as Record<string, unknown>[];
  const subtotal = items.reduce(
    (sum, i) => sum + Number(i["quantity"] ?? 0) * Number(i["unit_price"] ?? 0) - Number(i["discount"] ?? 0),
    0,
  );
  return Math.round((subtotal - Number(cart.discount ?? 0) + Number(cart.surcharge ?? 0)) * 100) / 100;
}

async function resetCart(sessionId: string, revision: number, snapshot?: ParkedSale) {
  const db = await admin();
  const { error } = await db
    .from("pdv_carts")
    .update({
      items: (snapshot?.items ?? []) as never,
      payments: (snapshot?.payments ?? []) as never,
      discount: snapshot?.discount ?? 0,
      surcharge: snapshot?.surcharge ?? 0,
      commercial_context: (snapshot?.commercialContext ?? {}) as never,
      sale_token: snapshot?.saleToken ?? crypto.randomUUID(),
      stage: snapshot ? "atendimento" : "aguardando",
      revision: revision + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("session_id", sessionId)
    .eq("revision", revision);
  if (error) throw new Error(error.message);
}

/** Deixa a venda atual em espera (standby) e libera o caixa para outra. */
export async function parkSaleOperation({
  data,
  context,
}: {
  data: ReturnType<typeof parkSaleInput>;
  context: BridgeContext;
}) {
  const { session, cart } = await loadCart(data.companyId, data.sessionId);
  const roles = await rolesOf(data.companyId, context.userId);
  if (session.operator_id !== context.userId && !isSupervisor(roles))
    throw new Error("Sem permissão neste caixa");
  const items = Array.isArray(cart.items) ? cart.items : [];
  if (!items.length) throw new Error("Não há venda em andamento para deixar em espera");
  const { parked, overrides } = await loadParked(data.companyId);
  const entry: ParkedSale = {
    id: crypto.randomUUID(),
    sessionId: data.sessionId,
    operatorId: session.operator_id,
    label:
      data.label ||
      (data.needsCustomer
        ? `Fiado aguardando cadastro${data.customerName ? `: ${data.customerName}` : ""}`
        : "Venda em espera"),
    needsCustomer: !!data.needsCustomer,
    customerName: data.customerName ?? "",
    resolvedCustomerId: null,
    parkedAt: new Date().toISOString(),
    saleToken: cart.sale_token,
    items,
    payments: Array.isArray(cart.payments) ? cart.payments : [],
    discount: Number(cart.discount ?? 0),
    surcharge: Number(cart.surcharge ?? 0),
    commercialContext: (cart.commercial_context ?? {}) as Record<string, unknown>,
    total: cartTotal(cart),
  };
  await saveParked(data.companyId, overrides, [...parked, entry]);
  await resetCart(data.sessionId, cart.revision);
  return { ok: true, parkedId: entry.id };
}

/** Alterna: traz a venda em espera de volta (a atual, se houver, fica em espera). */
export async function restoreParkedSaleOperation({
  data,
  context,
}: {
  data: ReturnType<typeof restoreParkedSaleInput>;
  context: BridgeContext;
}) {
  const { session, cart } = await loadCart(data.companyId, data.sessionId);
  const roles = await rolesOf(data.companyId, context.userId);
  if (session.operator_id !== context.userId && !isSupervisor(roles))
    throw new Error("Sem permissão neste caixa");
  const { parked, overrides } = await loadParked(data.companyId);
  const target = parked.find((p) => p.id === data.parkedId && p.sessionId === data.sessionId);
  if (!target) throw new Error("Venda em espera não encontrada");
  let next = parked.filter((p) => p.id !== target.id);
  const items = Array.isArray(cart.items) ? cart.items : [];
  if (items.length) {
    next = [
      ...next,
      {
        id: crypto.randomUUID(),
        sessionId: data.sessionId,
        operatorId: session.operator_id,
        label: "Venda em espera",
        needsCustomer: false,
        customerName: "",
        resolvedCustomerId: null,
        parkedAt: new Date().toISOString(),
        saleToken: cart.sale_token,
        items,
        payments: Array.isArray(cart.payments) ? cart.payments : [],
        discount: Number(cart.discount ?? 0),
        surcharge: Number(cart.surcharge ?? 0),
        commercialContext: (cart.commercial_context ?? {}) as Record<string, unknown>,
        total: cartTotal(cart),
      },
    ];
  }
  await saveParked(data.companyId, overrides, next);
  await resetCart(data.sessionId, cart.revision, target);
  return { ok: true, resolvedCustomerId: target.resolvedCustomerId };
}

export async function listParkedSalesOperation({
  data,
  context,
}: {
  data: ReturnType<typeof listParkedSalesInput>;
  context: BridgeContext;
}) {
  const roles = await rolesOf(data.companyId, context.userId);
  const { parked } = await loadParked(data.companyId);
  const visible = isSupervisor(roles)
    ? parked
    : parked.filter((p) => p.operatorId === context.userId);
  return {
    parked: visible
      .filter((p) => !data.sessionId || p.sessionId === data.sessionId)
      .map((p) => ({
        id: p.id,
        sessionId: p.sessionId,
        operatorId: p.operatorId,
        label: p.label,
        needsCustomer: p.needsCustomer,
        customerName: p.customerName,
        resolvedCustomerId: p.resolvedCustomerId,
        parkedAt: p.parkedAt,
        total: p.total,
        itemsCount: p.items.length,
      })),
  };
}

/**
 * Admin cadastra o cliente completo e cria o acesso dele (telefone + senha
 * aleatória). Operador não cria cadastro. Retorna a senha uma única vez para
 * o admin enviar ao cliente (ex.: WhatsApp).
 */
export async function createCustomerAccountOperation({
  data,
  context,
}: {
  data: ReturnType<typeof createCustomerAccountInput>;
  context: BridgeContext;
}) {
  const roles = await rolesOf(data.companyId, context.userId);
  if (!isSupervisor(roles))
    throw new Error("Somente o administrador pode cadastrar cliente para fiado");
  const db = await admin();

  const { data: existing } = await db
    .from("commercial_records")
    .select("id, details")
    .eq("company_id", data.companyId)
    .eq("kind", "customer")
    .limit(1000);
  const duplicate = (existing ?? []).find((c) => {
    const d = (c.details ?? {}) as Record<string, unknown>;
    return (
      String(d["email"] ?? "").toLowerCase() === data.email ||
      String(d["phone"] ?? "").replace(/\D/g, "") === data.phone
    );
  });
  if (duplicate) throw new Error("Já existe cliente com este e-mail ou telefone nesta empresa");

  // Garante o recurso Clientes ligado no perfil (o banco recusa sem ele).
  {
    const { parked: _p, overrides } = await loadParked(data.companyId);
    if (overrides["customers"] !== true)
      await db
        .from("company_business_profiles")
        .update({ feature_overrides: { ...overrides, customers: true } as never })
        .eq("company_id", data.companyId);
  }
  const details = {
    document: data.document ?? "",
    phone: data.phone,
    email: data.email,
    address: data.address ?? "",
    district: data.district ?? "",
    city: data.city ?? "",
    state: data.state ?? "",
    zip: data.zip ?? "",
    notes: data.notes ?? "",
    birthdate: data.birthdate ?? "",
  };
  const { data: customer, error: customerError } = await db
    .from("commercial_records")
    .insert({ company_id: data.companyId, kind: "customer", name: data.name, status: "ativo", details })
    .select("id")
    .single();
  if (customerError) throw new Error(customerError.message);

  const password = randomPassword(10);
  let userId: string | null = null;
  const { data: created, error: createError } = await db.auth.admin.createUser({
    email: data.email,
    password,
    email_confirm: true,
    user_metadata: { name: data.name, phone: data.phone },
  });
  if (created?.user) userId = created.user.id;
  else {
    // E-mail já tem conta: vincula a conta existente e redefine a senha.
    const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const found = list?.users.find((u) => u.email?.toLowerCase() === data.email);
    if (!found) {
      await db.from("commercial_records").delete().eq("id", customer.id);
      throw new Error(createError?.message ?? "Não foi possível criar o acesso do cliente");
    }
    userId = found.id;
    const { error: pwError } = await db.auth.admin.updateUserById(userId, { password });
    if (pwError) throw new Error("Cliente cadastrado, mas não foi possível definir a senha de acesso");
  }

  const { error: linkError } = await db.from("customer_portal_links").insert({
    company_id: data.companyId,
    customer_id: customer.id,
    email: data.email,
    user_id: userId,
    linked_at: new Date().toISOString(),
  });
  if (linkError) throw new Error(linkError.message);

  if (data.standbyId) {
    const { parked, overrides } = await loadParked(data.companyId);
    await saveParked(
      data.companyId,
      overrides,
      parked.map((p) =>
        p.id === data.standbyId
          ? { ...p, needsCustomer: false, resolvedCustomerId: customer.id, label: `Cliente cadastrado: ${data.name}` }
          : p,
      ),
    );
  }

  await db.from("audit_log").insert({
    company_id: data.companyId,
    user_id: context.userId,
    action: "create_customer_account",
    entity: "commercial_records",
    entity_id: customer.id,
    details: { name: data.name, email: data.email, phone: data.phone },
  });
  return { ok: true, customerId: customer.id, password, phone: data.phone, email: data.email, name: data.name };
}
