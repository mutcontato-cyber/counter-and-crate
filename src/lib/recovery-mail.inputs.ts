import { z } from "zod";

export const recoveryEmailInput = (d: unknown) =>
  z.object({ email: z.string().trim().toLowerCase().email().max(254) }).strict().parse(d);
