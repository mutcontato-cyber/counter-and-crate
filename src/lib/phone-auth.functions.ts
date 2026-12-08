import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { signInWithPhoneInput, setMyLoginPhoneInput } from "./phone-auth.inputs";

export const signInWithPhone = createServerFn({ method: "POST" })
  .inputValidator(signInWithPhoneInput)
  .handler(async (args) => {
    const { signInWithPhoneOperation } = await import("./phone-auth.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("signInWithPhone", args.data, () => signInWithPhoneOperation(args));
  });

export const setMyLoginPhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(setMyLoginPhoneInput)
  .handler(async (args) => {
    const { setMyLoginPhoneOperation } = await import("./phone-auth.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("setMyLoginPhone", args.data, () => setMyLoginPhoneOperation(args));
  });
