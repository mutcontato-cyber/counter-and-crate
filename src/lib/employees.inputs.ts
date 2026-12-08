import { phoneDigits, randomPassword } from "./login-id";
import { z } from "zod";

const schema = z.object({
  companyId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(255),
  phone: z.string().trim().transform(phoneDigits).pipe(z.string().min(10).max(13)),
  password: z.string().min(6).max(72),
  role: z.enum(["gerente_geral", "operador_caixa", "estoquista", "conferente", "comprador", "financeiro", "contador", "fiscal"]),
  storeId: z.string().uuid(),
  internalCode: z.string().trim().max(30).optional(),
  jobTitle: z.string().trim().max(80).optional(),
});



const roleSchema = z.object({
  companyId: z.string().uuid(),
  userId: z.string().uuid(),
  role: schema.shape.role,
});



const resetSchema = z.object({
  companyId: z.string().uuid(),
  userId: z.string().uuid(),
  email: z.string().trim().toLowerCase().email().max(255),
  phone: z.string().trim().transform(phoneDigits).pipe(z.string().min(10).max(13)),
});

/** Owner resets an employee's access: new random password plus updated email/phone. */


export const createEmployeeInput = (input: unknown) => schema.parse(input);
export const changeEmployeeRoleInput = (input: unknown) => roleSchema.parse(input);
export const resetEmployeeAccessInput = (input: unknown) => resetSchema.parse(input);
