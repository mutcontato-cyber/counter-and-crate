import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { effectiveUnits, expenseShares, productValueWeight } from './product-profit';
export const expensesQuery = (companyId: string) => queryOptions({ queryKey: ['recurring-expenses', companyId], queryFn: async () => {
  const { data, error } = await supabase.from('recurring_expenses').select('*').eq('company_id', companyId).order('name');
  if (error) throw error;
  return data;
} });
export const activeProductCountQuery = (companyId: string) => queryOptions({ queryKey: ['active-product-count', companyId], queryFn: async () => {
  const { count, error } = await supabase.from('products').select('id', { count: 'exact', head: true }).eq('company_id', companyId).eq('active', true);
  if (error) throw error;
  return count ?? 0;
} });
export const financeSettingsQuery = (companyId: string) => queryOptions({ queryKey: ['finance-settings', companyId], queryFn: async () => {
  const { data, error } = await supabase.from('company_finance_settings').select('default_tax_percent').eq('company_id', companyId).maybeSingle();
  if (error) throw error;
  return { defaultTax: Number(data?.default_tax_percent ?? 0) };
} });

/**
 * Percentuais manuais de rateio dos custos fixos, por produto.
 * Ficam nas configurações da empresa (feature_overrides.expense_shares)
 * porque a tabela de produtos ainda não tem coluna para isso; quem não tem
 * percentual manual entra no rateio automático do restante.
 */
export function manualExpenseShares(featureOverrides: unknown): Map<string, number> {
  const shares = new Map<string, number>();
  if (!featureOverrides || typeof featureOverrides !== 'object') return shares;
  const raw = (featureOverrides as Record<string, unknown>)['expense_shares'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return shares;
  for (const [productId, percent] of Object.entries(raw as Record<string, unknown>)) {
    const value = Number(percent);
    if (Number.isFinite(value) && value >= 0) shares.set(productId, Math.min(100, value));
  }
  return shares;
}

async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw error;
    all.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return all;
}

/** Pesos (custo × quantidade), estoque e percentual de rateio de cada produto ativo. */
export const allocationBaseQuery = (companyId: string) => queryOptions({ queryKey: ['allocation-base', companyId], queryFn: async () => {
  const [products, costRows, stockRows, profile] = await Promise.all([
    fetchAll((from, to) =>
      supabase.from('products').select('id, expected_monthly_units').eq('company_id', companyId).eq('active', true).order('id').range(from, to),
    ),
    fetchAll((from, to) =>
      supabase.from('product_costs').select('product_id, cost').eq('company_id', companyId).order('product_id').range(from, to),
    ),
    fetchAll((from, to) =>
      supabase.from('stock_levels').select('product_id, quantity').eq('company_id', companyId).order('product_id').range(from, to),
    ),
    supabase.from('company_business_profiles').select('feature_overrides').eq('company_id', companyId).maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  const costs = new Map(costRows.map(r => [r.product_id, Number(r.cost)]));
  const stock = new Map<string, number>();
  for (const r of stockRows) stock.set(r.product_id, (stock.get(r.product_id) ?? 0) + Number(r.quantity));
  const weights = new Map<string, number>(); let total = 0;
  for (const r of products) { const w = productValueWeight(true, costs.get(r.id), effectiveUnits(stock.get(r.id), r.expected_monthly_units == null ? null : Number(r.expected_monthly_units))); weights.set(r.id, w); total += w; }
  const manualShares = manualExpenseShares(profile.data?.feature_overrides);
  const shares = expenseShares(weights, manualShares);
  return { total, weights, stock, count: products.length, manualShares, shares };
} });
