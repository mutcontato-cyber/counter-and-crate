import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { allocationWeight } from './product-profit';
export const expensesQuery = (companyId: string) => queryOptions({ queryKey: ['recurring-expenses', companyId], queryFn: async () => {
  const { data, error } = await supabase.from('recurring_expenses').select('*').eq('company_id', companyId).order('name');
  if (error) throw error;
  return data;
} });
export const activeProductCountQuery = (companyId: string) => queryOptions({ queryKey: ['active-product-count', companyId], queryFn: async () => {
  const { count, error } = await supabase.from('products').select('id', { count: 'exact', head: true }).eq('company_id', companyId).eq('active', true);
  if (error) throw error;
  return count ?? 0;
} });/** Sum of cost × forecast units over active products, plus each product's weight. */
export const allocationBaseQuery = (companyId: string) => queryOptions({ queryKey: ['allocation-base', companyId], queryFn: async () => {
  const [p, c] = await Promise.all([
    supabase.from('products').select('id, expected_monthly_units').eq('company_id', companyId).eq('active', true).range(0, 9999),
    supabase.from('product_costs').select('product_id, cost').eq('company_id', companyId).range(0, 9999),
  ]);
  if (p.error) throw p.error; if (c.error) throw c.error;
  const costs = new Map((c.data ?? []).map(r => [r.product_id, Number(r.cost)]));
  const weights = new Map<string, number>(); let total = 0;
  for (const r of p.data ?? []) { const w = allocationWeight(true, costs.get(r.id), r.expected_monthly_units == null ? null : Number(r.expected_monthly_units)); weights.set(r.id, w); total += w; }
  return { total, weights, count: p.data?.length ?? 0 };
} });
