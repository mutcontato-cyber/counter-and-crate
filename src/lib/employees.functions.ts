import { phoneDigits, randomPassword } from "./login-id";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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
export const createEmployee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => schema.parse(input))
  .handler(async (args) => {
    const { createEmployeeOperation } = await import("./employees.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("createEmployee", args.data, () => createEmployeeOperation(args));
  });

export const changeEmployeeRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => roleSchema.parse(input))
  .handler(async (args) => {
    const { changeEmployeeRoleOperation } = await import("./employees.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("changeEmployeeRole", args.data, () => changeEmployeeRoleOperation(args));
  });

export const resetEmployeeAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => resetSchema.parse(input))
  .handler(async (args) => {
    const { resetEmployeeAccessOperation } = await import("./employees.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("resetEmployeeAccess", args.data, () => resetEmployeeAccessOperation(args));
  });
