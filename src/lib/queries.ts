import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const storesQuery = (companyId: string) => queryOptions({
  queryKey: ["stores", companyId],
  queryFn: async () => {
    const { data, error } = await supabase.from("stores").select("*").eq("company_id", companyId).order("created_at");
    if (error) throw error; return data;
  },
});

export const productsQuery = (companyId: string) => queryOptions({
  queryKey: ["products", companyId],
  queryFn: async () => {
    // O banco devolve no máximo 1000 linhas por consulta: pagina até acabar,
    // para bases importadas com mais de mil produtos aparecerem inteiras.
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("products")
        .select("*, categories(name), suppliers(name)").eq("company_id", companyId)
        .order("description").order("id").range(from, from + 999);
      if (error) throw error;
      all.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return all;
  },
});

export const categoriesQuery = (companyId: string) => queryOptions({
  queryKey: ["categories", companyId],
  queryFn: async () => {
    const { data, error } = await supabase.from("categories").select("*").eq("company_id", companyId).order("name");
    if (error) throw error; return data;
  },
});

export const suppliersQuery = (companyId: string) => queryOptions({
  queryKey: ["suppliers", companyId],
  queryFn: async () => {
    const { data, error } = await supabase.from("suppliers").select("*").eq("company_id", companyId).order("name");
    if (error) throw error; return data;
  },
});

export const employeesQuery = (companyId: string) => queryOptions({
  queryKey: ["employees", companyId],
  queryFn: async () => {
    const { data, error } = await supabase.from("employees").select("*").eq("company_id", companyId).order("name");
    if (error) throw error; return data;
  },
});
