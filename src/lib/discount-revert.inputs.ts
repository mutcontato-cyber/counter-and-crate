import { z } from "zod";

const schema = z.object({
  companyId: z.string().uuid(),
  requestId: z.string().uuid(),
});

export const revertDiscountInput = (input: unknown) => schema.parse(input);
