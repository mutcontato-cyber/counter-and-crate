import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { phoneDigits } from "./login-id";

/** Signs an employee in by phone without revealing which email belongs to it. */
export const signInWithPhone = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ phone: z.string().trim().min(10).max(30), password: z.string().min(1).max(72) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createClient } = await import("@supabase/supabase-js");
    const fail = { ok: false as const, error: "Telefone ou senha incorretos" };
    const digits = phoneDigits(data.phone);
    const emails: string[] = [];
    const { data: emp } = await supabaseAdmin.from("employees").select("email").eq("phone", digits).eq("active", true).maybeSingle();
    if (emp) emails.push(emp.email);
    // Customers with a linked portal account whose registered phone matches.
    const { data: links } = await supabaseAdmin.from("customer_portal_links").select("user_id, customer_id").not("user_id", "is", null).limit(1000);
    if (links?.length) {
      const { data: customers } = await supabaseAdmin.from("commercial_records").select("id, details").in("id", links.map((l) => l.customer_id));
      for (const c of customers ?? []) {
        const phone = (c.details as Record<string, unknown> | null)?.["phone"];
        if (typeof phone !== "string" || phoneDigits(phone) !== digits) continue;
        const uid = links.find((l) => l.customer_id === c.id)?.user_id;
        if (!uid) continue;
        const { data: u } = await supabaseAdmin.auth.admin.getUserById(uid);
        if (u.user?.email && !emails.includes(u.user.email)) emails.push(u.user.email);
      }
    }
    const anon = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, { auth: { persistSession: false, autoRefreshToken: false } });
    for (const email of emails.slice(0, 3)) {
      const { data: s, error } = await anon.auth.signInWithPassword({ email, password: data.password });
      if (!error && s.session) return { ok: true as const, access_token: s.session.access_token, refresh_token: s.session.refresh_token };
    }
    return fail;
  });

/** Any signed-in staff member sets the phone they use to sign in. */
export const setMyLoginPhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ phone: z.string().trim().transform(phoneDigits).pipe(z.string().min(10).max(13)) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: other } = await supabaseAdmin.from("employees").select("id").eq("phone", data.phone).neq("user_id", context.userId).maybeSingle();
    if (other) throw new Error("Este telefone já está em uso por outra pessoa");
    const { data: rows, error } = await supabaseAdmin.from("employees").update({ phone: data.phone }).eq("user_id", context.userId).select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("Cadastro de funcionário não encontrado");
    return { ok: true };
  });
