import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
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