import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { applyFiadoPricesInput, registerFiadoTermsInput, settleFiadoInput } from "./credit-terms.inputs";

export const registerFiadoTerms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(registerFiadoTermsInput)
  .handler(async (args) => {
    const op = await import("./credit-terms.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation(
      "registerFiadoTerms",
      args.data,
      () => op.registerFiadoTermsOperation(args),
      "RECOVERY_BRIDGE_URL",
    );
  });

export const settleFiado = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(settleFiadoInput)
  .handler(async (args) => {
    const op = await import("./credit-terms.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation(
      "settleFiado",
      args.data,
      () => op.settleFiadoOperation(args),
      "RECOVERY_BRIDGE_URL",
    );
  });

export const applyFiadoPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(applyFiadoPricesInput)
  .handler(async (args) => {
    const op = await import("./credit-terms.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation(
      "applyFiadoPrices",
      args.data,
      () => op.applyFiadoPricesOperation(args),
      "RECOVERY_BRIDGE_URL",
    );
  });
