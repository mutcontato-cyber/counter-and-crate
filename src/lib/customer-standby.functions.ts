import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  createCustomerAccountInput,
  listParkedSalesInput,
  parkSaleInput,
  restoreParkedSaleInput,
} from "./customer-standby.inputs";

async function forward<T>(action: string, data: unknown, local: () => Promise<T>) {
  const { forwardCloudOperation } = await import("./cloud-bridge.server");
  return forwardCloudOperation(action, data, local, "RECOVERY_BRIDGE_URL");
}

export const createCustomerAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(createCustomerAccountInput)
  .handler(async (args) => {
    const op = await import("./customer-standby.server");
    return forward("createCustomerAccount", args.data, () => op.createCustomerAccountOperation(args));
  });

export const parkSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parkSaleInput)
  .handler(async (args) => {
    const op = await import("./customer-standby.server");
    return forward("parkSale", args.data, () => op.parkSaleOperation(args));
  });

export const restoreParkedSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(restoreParkedSaleInput)
  .handler(async (args) => {
    const op = await import("./customer-standby.server");
    return forward("restoreParkedSale", args.data, () => op.restoreParkedSaleOperation(args));
  });

export const listParkedSales = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(listParkedSalesInput)
  .handler(async (args) => {
    const op = await import("./customer-standby.server");
    return forward("listParkedSales", args.data, () => op.listParkedSalesOperation(args));
  });
