import { toLoginEmail } from "./login-id";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const schema = z.object({
  companyId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().min(8).max(255).transform(toLoginEmail).pipe(z.string().email()),
  password: z.string().min(6).max(72),
  role: z.enum(["gerente_geral", "operador_caixa", "estoquista", "conferente", "comprador", "financeiro", "contador", "fiscal"]),
  storeId: z.string().uuid(),
  internalCode: z.string().trim().max(30).optional(),
  jobTitle: z.string().trim().max(80).optional(),
});

export const createEmployee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => schema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isOwner } = await context.supabase.rpc("is_owner", { _company: data.companyId });
    if (!isOwner) throw new Error("Somente o proprietário pode cadastrar funcionários");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: store } = await supabaseAdmin.from("stores").select("id").eq("id", data.storeId).eq("company_id", data.companyId).maybeSingle();
    if (!store) throw new Error("Loja inválida");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email, password: data.password, email_confirm: true, user_metadata: { name: data.name },
    });
    if (error || !created.user) throw new Error(error?.message?.includes("already") ? "Telefone ou e-mail já cadastrado" : (error?.message ?? "Falha ao criar usuário"));
    const uid = created.user.id;
    const { error: e1 } = await supabaseAdmin.from("employees").insert({
      company_id: data.companyId, user_id: uid, store_id: data.storeId, name: data.name, email: data.email,
      internal_code: data.internalCode || null, job_title: data.jobTitle || null,
    });
    if (e1) { await supabaseAdmin.auth.admin.deleteUser(uid); throw new Error(e1.message); }
    const { error: e2 } = await supabaseAdmin.from("user_roles").insert({ user_id: uid, company_id: data.companyId, role: data.role });
    if (e2) throw new Error(e2.message);
    await supabaseAdmin.from("audit_log").insert({ company_id: data.companyId, user_id: context.userId, action: "create_employee", entity: "employees", entity_id: uid, details: { role: data.role, email: data.email } });
    return { ok: true };
  });

const roleSchema = z.object({
  companyId: z.string().uuid(),
  userId: z.string().uuid(),
  role: schema.shape.role,
});

export const changeEmployeeRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => roleSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isOwner } = await context.supabase.rpc("is_owner", { _company: data.companyId });
    if (!isOwner) throw new Error("Somente o proprietário pode alterar permissões");
    if (data.userId === context.userId) throw new Error("Não é possível alterar o próprio perfil");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId).eq("company_id", data.companyId).neq("role", "proprietario");
    const { error } = await supabaseAdmin.from("user_roles").insert({ user_id: data.userId, company_id: data.companyId, role: data.role });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
