import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CIELO_BASE, cieloStatusFromHttp, cieloOrderResult, type CieloOrder } from "./cielo";

const schema = z.object({
  companyId: z.string().uuid(), accountId: z.string().uuid().optional(),
  displayName: z.string().trim().min(2).max(80), environment: z.enum(["teste", "producao"]),
  clientId: z.string().trim().min(4).max(200), accessToken: z.string().trim().max(500).optional(),
  merchantCode: z.string().trim().min(4).max(40), methods: z.array(z.enum(["debito", "credito", "credito_parcelado", "pix", "tef"])).min(1),
});

export const connectCielo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => schema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: isOwner } = await context.supabase.rpc("is_owner", { _company: data.companyId });
    if (!isOwner) throw new Error("Somente o proprietário pode conectar instituições");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    let accountId = data.accountId;
    if (accountId) {
      const { data: acc } = await db.from("payment_accounts").select("id").eq("id", accountId).eq("company_id", data.companyId).eq("provider", "cielo").maybeSingle();
      if (!acc) throw new Error("Conta Cielo não encontrada");
    } else {
      const { data: acc, error } = await db.from("payment_accounts").insert({ company_id: data.companyId, provider: "cielo", display_name: data.displayName, environment: data.environment, methods: data.methods, account_label: `EC ${data.merchantCode}` }).select("id").single();
      if (error) throw new Error("Não foi possível criar a conta Cielo");
      accountId = acc.id;
    }
    const { data: old } = await db.from("payment_credentials").select("access_token").eq("account_id", accountId).maybeSingle();
    const token = data.accessToken || old?.access_token;
    if (!token) throw new Error("Informe o Access-Token");
    let code = 0;
    try {
      const r = await fetch(`${CIELO_BASE[data.environment]}/orders?page=0&pageSize=1`, { headers: { "Client-Id": data.clientId, "Access-Token": token, "Merchant-Id": data.merchantCode, Accept: "application/json" } });
      code = r.status;
      if (!r.ok) console.error("cielo test rejected", data.environment, code, (await r.text()).slice(0, 300));
    } catch (e) { console.error("cielo test failed", e); }
    const result = code ? cieloStatusFromHttp(code) : { status: "erro" as const, detail: "Não foi possível falar com a Cielo agora." };
    await db.from("payment_credentials").upsert({ account_id: accountId, company_id: data.companyId, client_id: data.clientId, access_token: token, merchant_code: data.merchantCode, updated_at: new Date().toISOString() });
    const ok = result.status === "conectado";
    await db.from("payment_accounts").update({ display_name: data.displayName, environment: data.environment, methods: data.methods, account_label: `EC ${data.merchantCode}`, status: result.status, status_detail: result.detail, verified_at: ok ? new Date().toISOString() : null, ...(ok ? {} : { active: false, is_default: false }) }).eq("id", accountId);
    await db.from("audit_log").insert({ company_id: data.companyId, user_id: context.userId, action: "cielo_connect_test", entity: "payment_accounts", entity_id: accountId, details: { status: result.status, environment: data.environment } });
    return { accountId, status: result.status, detail: result.detail };
  });

export const cieloCredentialInfo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid(), accountId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isOwner } = await context.supabase.rpc("is_owner", { _company: data.companyId });
    if (!isOwner) return { clientId: null, merchantCode: null, hasToken: false };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: c } = await db.from("payment_credentials").select("client_id, merchant_code").eq("account_id", data.accountId).eq("company_id", data.companyId).maybeSingle();
    return { clientId: c?.client_id ?? null, merchantCode: c?.merchant_code ?? null, hasToken: !!c };
  });

type Cred = { client_id: string; access_token: string; merchant_code: string };
const cieloHeaders = (c: Cred) => ({ "Client-Id": c.client_id, "Access-Token": c.access_token, "Merchant-Id": c.merchant_code, Accept: "application/json", "Content-Type": "application/json" });

/** Loads a transaction the caller may operate: own session's operator, or a company supervisor. */
async function loadTx(ctx: { supabase: any; userId: string }, companyId: string, transactionId: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: t } = await db.from("payment_transactions").select("*").eq("id", transactionId).eq("company_id", companyId).maybeSingle();
  if (!t) throw new Error("Cobrança não encontrada");
  if (t.operator_id !== ctx.userId) { const { data: sup } = await ctx.supabase.rpc("pdv_supervisor", { p_company: companyId }); if (!sup) throw new Error("Sem acesso a esta cobrança"); }
  const { data: cred } = await db.from("payment_credentials").select("client_id, access_token, merchant_code").eq("account_id", t.account_id).maybeSingle();
  if (!cred) throw new Error("Cielo sem credenciais");
  return { db, t, cred: cred as Cred };
}

export const cieloCharge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid(), sessionId: z.string().uuid(), accountId: z.string().uuid(), modality: z.enum(["debito", "credito"]), amount: z.number().positive().max(999999), terminalId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: s } = await db.from("cash_sessions").select("id, company_id, operator_id, status").eq("id", data.sessionId).eq("company_id", data.companyId).maybeSingle();
    if (!s || s.status !== "aberto") throw new Error("Caixa não está aberto");
    if (s.operator_id !== context.userId) throw new Error("Somente o operador deste caixa pode cobrar");
    const { data: acc } = await db.from("payment_accounts").select("id, provider, status, active, methods, environment").eq("id", data.accountId).eq("company_id", data.companyId).maybeSingle();
    if (!acc || acc.provider !== "cielo" || acc.status !== "conectado" || !acc.active || !(acc.methods ?? []).includes(data.modality)) throw new Error("Cielo não está conectada e ativa para esta modalidade");
    const { data: access } = await db.from("payment_operator_access").select("user_id").eq("account_id", acc.id);
    if (access?.length && !access.some(a => a.user_id === context.userId)) throw new Error("Você não tem permissão para usar esta instituição");
    const { data: cart } = await db.from("pdv_carts").select("sale_token").eq("session_id", s.id).maybeSingle();
    if (!cart) throw new Error("Carrinho não encontrado");
    let terminal: { id: string; logical_number: string | null } | null = null;
    if (data.terminalId) { const { data: tm } = await db.from("payment_terminals").select("id, logical_number, active").eq("id", data.terminalId).eq("account_id", acc.id).maybeSingle(); if (!tm?.active) throw new Error("Maquininha indisponível"); terminal = tm; }
    const { data: cred } = await db.from("payment_credentials").select("client_id, access_token, merchant_code").eq("account_id", acc.id).maybeSingle();
    if (!cred) throw new Error("Cielo sem credenciais");
    const amount = Math.round(data.amount * 100) / 100; const cents = Math.round(amount * 100);
    const { data: tx, error } = await db.from("payment_transactions").insert({ company_id: data.companyId, account_id: acc.id, session_id: s.id, operator_id: context.userId, sale_token: cart.sale_token, method: data.modality, amount, idempotency_key: crypto.randomUUID(), terminal_id: terminal?.logical_number ?? null, environment: acc.environment, status: "aguardando" }).select("id").single();
    if (error || !tx) throw new Error("Não foi possível registrar a cobrança");
    const base = CIELO_BASE[acc.environment as "teste" | "producao"]; const h = cieloHeaders(cred as Cred);
    const fail = async (msg: string, detail?: unknown) => { console.error("cielo charge failed", detail); await db.from("payment_transactions").update({ status: "erro", updated_at: new Date().toISOString() }).eq("id", tx.id); throw new Error(msg); };
    try {
      const body = { number: tx.id.slice(0, 8), reference: `MutPDV ${tx.id.slice(0, 8)}`, status: "DRAFT", items: [{ sku: "MUTPDV", name: "Venda MutPDV", unit_price: cents, quantity: 1, unit_of_measure: "EACH" }], notes: data.modality === "debito" ? "Débito" : "Crédito", price: cents, ...(terminal?.logical_number ? { terminal_number: terminal.logical_number } : {}) };
      const r = await fetch(`${base}/orders`, { method: "POST", headers: h, body: JSON.stringify(body) });
      if (!r.ok) return await fail(`A Cielo recusou a cobrança (${r.status}).`, [r.status, (await r.text()).slice(0, 300)]);
      const created = await r.json() as { id?: string };
      if (!created.id) return await fail("A Cielo não devolveu o número do pedido.", created);
      const p = await fetch(`${base}/orders/${created.id}?operation=PLACE`, { method: "PUT", headers: h });
      if (!p.ok) return await fail(`A Cielo não liberou o pedido para a maquininha (${p.status}).`, [p.status, (await p.text()).slice(0, 300)]);
      await db.from("payment_transactions").update({ provider_reference: created.id, updated_at: new Date().toISOString() }).eq("id", tx.id);
      await db.from("audit_log").insert({ company_id: data.companyId, user_id: context.userId, action: "cielo_charge", entity: "payment_transactions", entity_id: tx.id, details: { amount, modality: data.modality, environment: acc.environment } });
      return { transactionId: tx.id, orderId: created.id, environment: acc.environment as string };
    } catch (e) { if (e instanceof Error && e.message.startsWith("A Cielo")) throw e; return await fail("Não foi possível falar com a Cielo agora.", e); }
  });

export const cieloChargeStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid(), transactionId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, t, cred } = await loadTx(context, data.companyId, data.transactionId);
    if (t.status !== "aguardando" || !t.provider_reference) return { status: t.status as string };
    const acc = await db.from("payment_accounts").select("environment").eq("id", t.account_id).single();
    const r = await fetch(`${CIELO_BASE[acc.data!.environment as "teste" | "producao"]}/orders/${t.provider_reference}`, { headers: cieloHeaders(cred) });
    if (!r.ok) { console.error("cielo status failed", r.status); return { status: "aguardando" }; }
    const status = cieloOrderResult(await r.json() as CieloOrder, Math.round(Number(t.amount) * 100));
    if (status !== "aguardando") await db.from("payment_transactions").update({ status, ...(status === "confirmado" ? { confirmed_at: new Date().toISOString() } : {}), updated_at: new Date().toISOString() }).eq("id", t.id).eq("status", "aguardando");
    return { status: status as string };
  });

export const cieloChargeCancel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid(), transactionId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, t, cred } = await loadTx(context, data.companyId, data.transactionId);
    if (t.status !== "aguardando") throw new Error("Só é possível cancelar cobranças que ainda aguardam pagamento");
    if (t.provider_reference) {
      const acc = await db.from("payment_accounts").select("environment").eq("id", t.account_id).single();
      const r = await fetch(`${CIELO_BASE[acc.data!.environment as "teste" | "producao"]}/orders/${t.provider_reference}`, { method: "DELETE", headers: cieloHeaders(cred) });
      if (!r.ok && r.status !== 404) { console.error("cielo cancel failed", r.status, (await r.text()).slice(0, 300)); throw new Error("A Cielo não cancelou o pedido. Se já foi pago na maquininha, aguarde a confirmação."); }
    }
    await db.from("payment_transactions").update({ status: "cancelado", updated_at: new Date().toISOString() }).eq("id", t.id).eq("status", "aguardando");
    return { status: "cancelado" };
  });
