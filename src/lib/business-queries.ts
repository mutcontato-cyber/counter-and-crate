import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { resolveBusiness } from "./business";
export const businessQuery = (company: string) =>
  queryOptions({
    queryKey: ["business", company],
    queryFn: async () => {
      const [s, p, r] = await Promise.all([
        supabase.from("business_segments").select("*").order("name"),
        supabase
          .from("company_business_profiles")
          .select("*")
          .eq("company_id", company)
          .maybeSingle(),
        supabase.from("pdv_role_permissions").select("*").eq("company_id", company),
      ]);
      if (s.error) throw s.error;
      if (p.error) throw p.error;
      if (r.error) throw r.error;
      const segment = s.data.find((x) => x.id === (p.data?.segment_id ?? "mercadinho"));
      return {
        segments: s.data,
        profile: p.data,
        permissions: r.data,
        business: resolveBusiness(segment, p.data),
      };
    },
  });
export const commercialQuery = (company: string) =>
  queryOptions({
    queryKey: ["commercial", company],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("commercial_records")
        .select("*")
        .eq("company_id", company)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data;
    },
  });
