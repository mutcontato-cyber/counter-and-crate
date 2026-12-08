import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createEmployeeInput, changeEmployeeRoleInput, resetEmployeeAccessInput } from "./employees.inputs";

export const createEmployee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(createEmployeeInput)
  .handler(async (args) => {
    const { createEmployeeOperation } = await import("./employees.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("createEmployee", args.data, () => createEmployeeOperation(args));
  });

export const changeEmployeeRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(changeEmployeeRoleInput)
  .handler(async (args) => {
    const { changeEmployeeRoleOperation } = await import("./employees.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("changeEmployeeRole", args.data, () => changeEmployeeRoleOperation(args));
  });

export const resetEmployeeAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(resetEmployeeAccessInput)
  .handler(async (args) => {
    const { resetEmployeeAccessOperation } = await import("./employees.server");
    const { forwardCloudOperation } = await import("./cloud-bridge.server");
    return forwardCloudOperation("resetEmployeeAccess", args.data, () => resetEmployeeAccessOperation(args));
  });
