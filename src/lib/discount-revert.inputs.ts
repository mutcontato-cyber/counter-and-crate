import { z } from "zod";

const schema = z.object({
  companyId: z.string().uuid(),
  requestId: z.string().uuid(),
  // Sem discount = anular (zero). Com discount = aplicar outro valor.
  discount: z.number().min(0).max(999999).optional(),
  note: z.string().trim().max(500).optional(),
});

export const revertDiscountInput = (input: unknown) => schema.parse(input);
