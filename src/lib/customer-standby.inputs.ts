import { z } from "zod";
import { phoneDigits } from "./login-id";

const uuid = z.string().uuid();
export const createCustomerAccountInput = (input: unknown) =>
  z
    .object({
      companyId: uuid,
      name: z.string().trim().min(2).max(160),
      email: z.string().trim().toLowerCase().email().max(255),
      phone: z.string().trim().transform(phoneDigits).pipe(z.string().min(10).max(13)),
      document: z.string().trim().max(30).optional(),
      address: z.string().trim().max(300).optional(),
      district: z.string().trim().max(120).optional(),
      city: z.string().trim().max(120).optional(),
      state: z.string().trim().max(2).optional(),
      zip: z.string().trim().max(12).optional(),
      notes: z.string().trim().max(500).optional(),
      birthdate: z.string().trim().max(10).optional(),
      standbyId: z.string().trim().max(80).optional(),
    })
    .parse(input);

export const parkSaleInput = (input: unknown) =>
  z
    .object({
      companyId: uuid,
      sessionId: uuid,
      label: z.string().trim().max(120).optional(),
      needsCustomer: z.boolean().optional(),
      customerName: z.string().trim().max(160).optional(),
    })
    .parse(input);

export const restoreParkedSaleInput = (input: unknown) =>
  z.object({ companyId: uuid, sessionId: uuid, parkedId: z.string().trim().min(1).max(80) }).parse(input);

export const listParkedSalesInput = (input: unknown) =>
  z.object({ companyId: uuid, sessionId: uuid.optional() }).parse(input);
