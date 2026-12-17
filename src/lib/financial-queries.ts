import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { manualExpenseShares } from "./expense-queries";
import type { CreditLoss } from "./financial-analysis";

async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

export function creditLosses(featureOverrides: unknown): Map<string, CreditLoss> {
  const losses = new Map<string, CreditLoss>();
  if (!featureOverrides || typeof featureOverrides !== "object") return losses;
  const raw = (featureOverrides as Record<string, unknown>)["credit_losses"];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return losses;
  for (const [debtId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const { amount, date } = value as { amount?: unknown; date?: unknown };
    if (typeof amount === "number" && amount > 0 && typeof date === "string")
      losses.set(debtId, { amount, date });
  }
  return losses;
}

/**
 * Dados reais dos últimos 13 meses para a análise financeira: vendas e itens
 * (competência), pagamentos e recebimentos de fiado (caixa), recebíveis em
 * aberto, custos atuais, despesas fixas e percentuais manuais por produto.
 */
export const financialDataQuery = (companyId: string) =>
  queryOptions({
    queryKey: ["financial-analysis", companyId],
    staleTime: 30_000,
    queryFn: async () => {
      const since = new Date();
      since.setMonth(since.getMonth() - 13);
      const sinceIso = since.toISOString();
      const [sales, receivables, receipts, costRows, expenses, profile] = await Promise.all([
        fetchAll((from, to) =>
          supabase
            .from("sales")
            .select("id, created_at, status, total")
            .eq("company_id", companyId)
            .gte("created_at", sinceIso)
            .order("created_at")
            .range(from, to),
        ),
        fetchAll((from, to) =>
          supabase
            .from("credit_receivables")
            .select("id, sale_id, principal, paid_total, due_date, status, created_at")
            .eq("company_id", companyId)
            .order("created_at")
            .range(from, to),
        ),
        fetchAll((from, to) =>
          supabase
            .from("credit_receipts")
            .select("debt_id, received_at, total")
            .eq("company_id", companyId)
            .gte("received_at", sinceIso)
            .order("received_at")
            .range(from, to),
        ),
        fetchAll((from, to) =>
          supabase
            .from("product_costs")
            .select("product_id, cost")
            .eq("company_id", companyId)
            .order("product_id")
            .range(from, to),
        ),
        supabase
          .from("recurring_expenses")
          .select("monthly_amount, active")
          .eq("company_id", companyId),
        supabase
          .from("company_business_profiles")
          .select("feature_overrides")
          .eq("company_id", companyId)
          .maybeSingle(),
      ]);
      if (expenses.error) throw expenses.error;
      if (profile.error) throw profile.error;

      const saleIds = sales.map((s) => s.id);
      const items: { sale_id: string; product_id: string; description: string; quantity: number; total: number }[] = [];
      const payments: { sale_id: string; method: string; amount: number }[] = [];
      for (let i = 0; i < saleIds.length; i += 200) {
        const chunk = saleIds.slice(i, i + 200);
        const [itemRows, paymentRows] = await Promise.all([
          fetchAll((from, to) =>
            supabase
              .from("sale_items")
              .select("sale_id, product_id, description, quantity, total")
              .eq("company_id", companyId)
              .in("sale_id", chunk)
              .order("id")
              .range(from, to),
          ),
          fetchAll((from, to) =>
            supabase
              .from("sale_payments")
              .select("sale_id, method, amount")
              .eq("company_id", companyId)
              .in("sale_id", chunk)
              .order("id")
              .range(from, to),
          ),
        ]);
        items.push(...itemRows);
        payments.push(...paymentRows);
      }

      return {
        sales,
        items,
        payments,
        receivables,
        receipts,
        costs: new Map(costRows.map((r) => [r.product_id, Number(r.cost)])),
        manualShares: manualExpenseShares(profile.data?.feature_overrides),
        losses: creditLosses(profile.data?.feature_overrides),
        monthlyFixedExpenses: (expenses.data ?? [])
          .filter((e) => e.active)
          .reduce((sum, e) => sum + Number(e.monthly_amount), 0),
      };
    },
  });
