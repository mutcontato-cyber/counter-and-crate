import { z } from "zod";

export const registerFiadoTermsInput = (input: unknown) =>
  z
    .object({
      companyId: z.string().uuid(),
      saleId: z.string().uuid(),
      punctualityPercent: z.number().min(0).max(100),
    })
    .parse(input);

export const settleFiadoInput = (input: unknown) =>
  z
    .object({
      companyId: z.string().uuid(),
      debtId: z.string().uuid(),
      method: z.string().trim().min(2).max(40),
      note: z.string().trim().min(3).max(500),
    })
    .parse(input);

export const applyFiadoPricesInput = (input: unknown) =>
  z
    .object({
      companyId: z.string().uuid(),
      sessionId: z.string().uuid(),
      percent: z.number().min(0.01).max(100),
    })
    .parse(input);
