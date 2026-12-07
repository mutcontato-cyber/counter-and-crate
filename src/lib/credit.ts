import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
export type CreditAmounts = { principal: number; days: number; interest: number; late_fee: number; total: number };
export type CreditDebt = { id: string; sale_id: string; company_id: string; company: string; store: string; customer_id: string; customer: string; due_date: string; created_at: string; status: string; principal: number; paid_total: number | null; paid_at: string | null; daily_interest_percent: number; late_fee_percent: number; grace_days: number; amounts: CreditAmounts; items: { description: string; quantity: number; unit_price: number; total: number; item_kind: string }[]; payments: { method: string; amount: number }[] };
export const creditQuery = (company: string | null, page: number) => queryOptions({
  queryKey: ["credit", company, page],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("credit_list", { ...(company ? { p_company: company } : {}), p_page: page });
    if (error) throw error;
    return (data ?? []) as unknown as CreditDebt[];
  },
});
export function calculateCredit(principal: number, due: string, daily: number, fee: number, grace: number, asOf: string): CreditAmounts {
  const days = Math.max(0, Math.round((Date.parse(asOf + "T00:00:00Z") - Date.parse(due + "T00:00:00Z")) / 86400000) - grace);
  const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const interest = round(principal * daily / 100 * days);
  const late_fee = days > 0 ? round(principal * fee / 100) : 0;
  return { principal: round(principal), days, interest, late_fee, total: round(principal + interest + late_fee) };
}
