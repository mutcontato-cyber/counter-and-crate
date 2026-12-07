import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PdvCart } from "./pdv-model";
async function fetchPdvData(company: string) {
  const [
    registers,
    sessions,
    carts,
    requests,
    sales,
    events,
    employees,
    settings,
    movements,
    openSessions,
    pendingRequests,
    availability,
  ] = await Promise.all([
    supabase
      .from("cash_registers")
      .select("*, stores(name)")
      .eq("company_id", company)
      .eq("active", true)
      .order("name"),
    supabase
      .from("cash_sessions")
      .select("*")
      .eq("company_id", company)
      .order("opened_at", { ascending: false })
      .limit(100),
    supabase
      .from("pdv_carts")
      .select("*, cash_sessions!inner(status)")
      .eq("company_id", company)
      .eq("cash_sessions.status", "aberto"),
    supabase
      .from("pdv_requests")
      .select("*")
      .eq("company_id", company)
      .order("requested_at", { ascending: false })
      .limit(200),
    supabase
      .from("sales")
      .select("*, sale_items(*), sale_payments(*)")
      .eq("company_id", company)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("pdv_events")
      .select("*")
      .eq("company_id", company)
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("employees").select("id,user_id,name,active,store_id").eq("company_id", company),
    supabase.from("pdv_settings").select("*").eq("company_id", company).maybeSingle(),
    supabase
      .from("cash_movements")
      .select("*")
      .eq("company_id", company)
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("cash_sessions").select("*").eq("company_id", company).eq("status", "aberto"),
    supabase.from("pdv_requests").select("*").eq("company_id", company).in("status", ["pendente", "em_analise"]),
    supabase.rpc("pdv_register_availability", { p_company: company }),
  ]);
  for (const result of [
    registers,
    sessions,
    carts,
    requests,
    sales,
    events,
    employees,
    settings,
    movements,
    openSessions,
    pendingRequests,
    availability,
  ])
    if (result.error) throw result.error;
  return {
    registers: (registers.data ?? []).filter((r) => availability.data?.some((a) => a.register_id === r.id)),
    availability: availability.data ?? [],
    sessions: [
      ...new Map(
        [...(openSessions.data ?? []), ...(sessions.data ?? [])].map((s) => [s.id, s]),
      ).values(),
    ],
    carts: (carts.data ?? []) as unknown as PdvCart[],
    requests: [
      ...new Map(
        [...(pendingRequests.data ?? []), ...(requests.data ?? [])].map((s) => [s.id, s]),
      ).values(),
    ],
    sales: sales.data ?? [],
    events: events.data ?? [],
    employees: employees.data ?? [],
    settings: settings.data,
    movements: movements.data ?? [],
  };
}
export const pdvDataQuery = (company: string) =>
  queryOptions({
    queryKey: ["pdv", company],
    staleTime: 10_000,
    queryFn: () => fetchPdvData(company),
  });
export type PdvData = Awaited<ReturnType<typeof fetchPdvData>>;

export type PdvHistoryFilters = {
  page: number;
  operator: string;
  caixa: string;
  action: string;
  status: string;
  from: string;
  to: string;
};
export const pdvHistoryQuery = (company: string, f: PdvHistoryFilters) =>
  queryOptions({
    queryKey: ["pdv-history", company, f],
    staleTime: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pdv_history", {
        p_company: company,
        p_page: f.page,
        p_operator: f.operator,
        p_session: f.caixa,
        p_action: f.action,
        p_status: f.status,
        p_from: f.from,
        p_to: f.to,
      });
      if (error) throw error;
      return data as unknown as {
        sales: PdvData["sales"];
        events: PdvData["events"];
        movements: PdvData["movements"];
        has_more: boolean;
      };
    },
  });
