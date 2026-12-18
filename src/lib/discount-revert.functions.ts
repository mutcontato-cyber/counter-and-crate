import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { revertDiscountInput } from "./discount-revert.inputs";

export const revertDiscount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(revertDiscountInput)
  .handler(async (args) => {
    const { revertDiscountOperation } = await import("./discount-revert.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation(
      "revertDiscount",
      args.data,
      () => revertDiscountOperation(args),
      "RECOVERY_BRIDGE_URL",
    );
  });
