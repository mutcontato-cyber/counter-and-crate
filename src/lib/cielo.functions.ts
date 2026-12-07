import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CIELO_BASE, cieloStatusFromHttp } from "./cielo";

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
