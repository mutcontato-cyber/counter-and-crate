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
  .handler(async (args) => {
    const { connectCieloOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("connectCielo", args.data, () => connectCieloOperation(args));
  });

export const cieloCredentialInfo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid(), accountId: z.string().uuid() }).parse(d))
  .handler(async (args) => {
    const { cieloCredentialInfoOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("cieloCredentialInfo", args.data, () => cieloCredentialInfoOperation(args));
  });

export const cieloCharge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid(), sessionId: z.string().uuid(), accountId: z.string().uuid(), modality: z.enum(["debito", "credito"]), amount: z.number().positive().max(999999), terminalId: z.string().uuid().optional() }).parse(d))
  .handler(async (args) => {
    const { cieloChargeOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("cieloCharge", args.data, () => cieloChargeOperation(args));
  });

export const cieloChargeStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid(), transactionId: z.string().uuid() }).parse(d))
  .handler(async (args) => {
    const { cieloChargeStatusOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("cieloChargeStatus", args.data, () => cieloChargeStatusOperation(args));
  });

export const cieloChargeCancel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid(), transactionId: z.string().uuid() }).parse(d))
  .handler(async (args) => {
    const { cieloChargeCancelOperation } = await import("./cielo.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("cieloChargeCancel", args.data, () => cieloChargeCancelOperation(args));
  });
