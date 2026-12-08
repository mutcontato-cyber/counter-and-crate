import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { phoneDigits } from "./login-id";

/** Signs an employee in by phone without revealing which email belongs to it. */
export const signInWithPhone = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ phone: z.string().trim().min(10).max(30), password: z.string().min(1).max(72) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createClient } = await import("@supabase/supabase-js");
    const fail = { ok: false as const, error: "Telefone ou senha incorretos" };
    const { data: emp } = await supabaseAdmin.from("employees").select("email").eq("phone", phoneDigits(data.phone)).eq("active", true).maybeSingle();
    if (!emp) return fail;
    const anon = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: s, error } = await anon.auth.signInWithPassword({ email: emp.email, password: data.password });
    if (error || !s.session) return fail;
    return { ok: true as const, access_token: s.session.access_token, refresh_token: s.session.refresh_token };
  });
