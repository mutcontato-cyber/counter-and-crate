import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { phoneDigits } from "./login-id";

/** Signs an employee in by phone without revealing which email belongs to it. */
export const signInWithPhone = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ phone: z.string().trim().min(10).max(30), password: z.string().min(1).max(72) }).parse(d))
  .handler(async (args) => {
    const { signInWithPhoneOperation } = await import("./phone-auth.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("signInWithPhone", args.data, () => signInWithPhoneOperation(args));
  });

export const setMyLoginPhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ phone: z.string().trim().transform(phoneDigits).pipe(z.string().min(10).max(13)) }).parse(d))
  .handler(async (args) => {
    const { setMyLoginPhoneOperation } = await import("./phone-auth.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("setMyLoginPhone", args.data, () => setMyLoginPhoneOperation(args));
  });
