import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { connectCieloInput, cieloCredentialInfoInput, cieloChargeInput, cieloChargeStatusInput, cieloChargeCancelInput } from "./cielo.inputs";

export const connectCielo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(connectCieloInput)
  .handler(async (args) => {
    const { connectCieloOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("connectCielo", args.data, () => connectCieloOperation(args));
  });

export const cieloCredentialInfo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(cieloCredentialInfoInput)
  .handler(async (args) => {
    const { cieloCredentialInfoOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("cieloCredentialInfo", args.data, () => cieloCredentialInfoOperation(args));
  });

export const cieloCharge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(cieloChargeInput)
  .handler(async (args) => {
    const { cieloChargeOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("cieloCharge", args.data, () => cieloChargeOperation(args));
  });

export const cieloChargeStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(cieloChargeStatusInput)
  .handler(async (args) => {
    const { cieloChargeStatusOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("cieloChargeStatus", args.data, () => cieloChargeStatusOperation(args));
  });

export const cieloChargeCancel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(cieloChargeCancelInput)
  .handler(async (args) => {
    const { cieloChargeCancelOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("cieloChargeCancel", args.data, () => cieloChargeCancelOperation(args));
  });
