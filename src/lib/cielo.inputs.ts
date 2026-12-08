import { z } from "zod";
import { CIELO_BASE, cieloStatusFromHttp, cieloOrderResult, type CieloOrder } from "./cielo";

const schema = z.object({
  companyId: z.string().uuid(), accountId: z.string().uuid().optional(),
  displayName: z.string().trim().min(2).max(80), environment: z.enum(["teste", "producao"]),
  clientId: z.string().trim().min(4).max(200), accessToken: z.string().trim().max(500).optional(),
  merchantCode: z.string().trim().min(4).max(40), methods: z.array(z.enum(["debito", "credito", "credito_parcelado", "pix", "tef"])).min(1),
});






export const connectCieloInput = (d: unknown) => schema.parse(d);
export const cieloCredentialInfoInput = (d: unknown) => z.object({ companyId: z.string().uuid(), accountId: z.string().uuid() }).parse(d);
export const cieloChargeInput = (d: unknown) => z.object({ companyId: z.string().uuid(), sessionId: z.string().uuid(), accountId: z.string().uuid(), modality: z.enum(["debito", "credito"]), amount: z.number().positive().max(999999), terminalId: z.string().uuid().optional() }).parse(d);
export const cieloChargeStatusInput = (d: unknown) => z.object({ companyId: z.string().uuid(), transactionId: z.string().uuid() }).parse(d);
export const cieloChargeCancelInput = (d: unknown) => z.object({ companyId: z.string().uuid(), transactionId: z.string().uuid() }).parse(d);
