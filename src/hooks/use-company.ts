import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/lib/roles";

export type CompanyContext = {
  company_id?: string;
  company_name?: string;
  roles?: AppRole[];
  active?: boolean;
  employee?: { id: string; name: string; store_id: string | null; email: string } | null;
};

export const companyQuery = queryOptions({
  queryKey: ["my_context"],
  queryFn: async (): Promise<CompanyContext> => {
    const { data, error } = await supabase.rpc("my_context");
    if (error) throw error;
    return (data ?? {}) as CompanyContext;
  },
  staleTime: 60_000,
});

export function useCompany() {
  const { data } = useSuspenseQuery(companyQuery);
  // Context may be empty during session transitions or omit roles. Normalize at
  // the shared read boundary, including already-cached responses, without
  // granting any capabilities when no roles were returned.
  return { ...data, roles: data?.roles ?? [] } as Required<Pick<CompanyContext, "company_id" | "company_name" | "roles">> & CompanyContext;
}
