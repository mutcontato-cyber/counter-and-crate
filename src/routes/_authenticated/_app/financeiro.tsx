import { createFileRoute, Link } from '@tanstack/react-router';
import { useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { companyQuery, useCompany } from '@/hooks/use-company';
import { expensesQuery, activeProductCountQuery, financeSettingsQuery } from '@/lib/expense-queries';
import { can } from '@/lib/roles';
import { brl } from '@/lib/format';
import { PageHeader } from '@/components/app/AppShell';
import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';
import { FinancialAnalysis } from '@/components/app/FinancialAnalysis';

export const Route = createFileRoute('/_authenticated/_app/financeiro')({
  head: () => ({ meta: [{ title: 'Análise financeira — MutPDV' }, { name: 'description', content: 'Lucratividade por competência e caixa, contas a receber e rentabilidade por produto.' }, { property: 'og:title', content: 'Análise financeira — MutPDV' }, { property: 'og:description', content: 'Quanto a empresa faturou, lucrou, gastou e tem para receber.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  loader: async ({ context }) => { const c = await context.queryClient.ensureQueryData(companyQuery); if (!c.company_id || !can(c.roles, 'manage_master')) return; await Promise.all([context.queryClient.ensureQueryData(expensesQuery(c.company_id)), context.queryClient.ensureQueryData(activeProductCountQuery(c.company_id)), context.queryClient.ensureQueryData(financeSettingsQuery(c.company_id))]); },
  component: FinanceGate,
});
function FinanceGate() { const c = useCompany(); return can(c.roles, 'manage_master') ? <FinanceReport /> : <><PageHeader title="Financeiro" /><p className="text-muted-foreground">Somente o proprietário pode acessar este relatório de custos.</p></>; }
function FinanceReport() {
  const c = useCompany();
  const { data: expenses } = useSuspenseQuery(expensesQuery(c.company_id));
  const { data: count } = useSuspenseQuery(activeProductCountQuery(c.company_id));
  const rows = expenses.filter(e => e.active).sort((a,b) => Number(b.monthly_amount) - Number(a.monthly_amount));
  const total = rows.reduce((s,e) => s + Number(e.monthly_amount), 0);
  return <><PageHeader title="Análise financeira" description="Lucratividade real da empresa: competência, caixa, recebíveis e produtos" actions={<Button asChild><Link to="/custos">Custos mensais <ArrowRight /></Link></Button>} /><FinancialAnalysis companyId={c.company_id} /><section className="mt-10"><h2 className="mb-4 text-lg font-semibold">Despesas recorrentes e imposto padrão</h2>
    <dl className="grid gap-6 border-y py-6 sm:grid-cols-3">{[['Despesas mensais',brl(total)],['Produtos ativos',String(count)],['Rateio médio por produto',count ? brl(total/count) : '—']].map(([k,v])=><div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="mt-2 text-2xl font-semibold">{v}</dd></div>)}</dl>
    <DefaultTax />
    <section className="mt-8"><h2 className="mb-4 text-lg font-semibold">Composição das despesas</h2><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-muted-foreground"><th className="py-3 text-left font-medium">Despesa</th><th className="py-3 text-right font-medium">Valor mensal</th><th className="py-3 text-right font-medium">Participação</th></tr></thead><tbody>{rows.map(e=><tr key={e.id} className="border-b"><td className="py-4 pr-4 break-words">{e.name}</td><td className="py-4 text-right tabular-nums">{brl(e.monthly_amount)}</td><td className="py-4 text-right tabular-nums">{total ? (Number(e.monthly_amount)/total*100).toFixed(1) : '0,0'}%</td></tr>)}{!rows.length && <tr><td colSpan={3} className="py-8 text-muted-foreground">Nenhuma despesa mensal cadastrada.</td></tr>}</tbody><tfoot><tr className="font-semibold"><td className="py-4">Total mensal</td><td className="py-4 text-right">{brl(total)}</td><td className="py-4 text-right">{total ? '100%' : '—'}</td></tr></tfoot></table></div></section></section>
  </>;
}
function DefaultTax() {
  const c = useCompany(); const qc = useQueryClient();
  const { data } = useSuspenseQuery(financeSettingsQuery(c.company_id));
  const [value, setValue] = useState(String(data.defaultTax)); const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); const n = Number(value.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n >= 100) { toast.error('Informe um imposto entre 0 e 99,99%.'); return; }
    setBusy(true);
    const { error } = await supabase.from('company_finance_settings').upsert({ company_id: c.company_id, default_tax_percent: n, updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) { toast.error('Não foi possível salvar o imposto.'); return; }
    await qc.invalidateQueries({ queryKey: ['finance-settings'] }); toast.success('Imposto padrão salvo.');
  }
  return <section className="mt-8 border-b pb-8"><h2 className="text-lg font-semibold">Imposto padrão sobre a venda</h2><p className="mt-1 text-sm text-muted-foreground">Usado em todos os produtos, exceto nos que tiverem imposto próprio.</p>
    <form onSubmit={save} className="mt-4 flex flex-wrap items-end gap-3"><div className="space-y-2"><Label htmlFor="default-tax">Imposto (%)</Label><Input id="default-tax" className="w-40" type="number" min="0" max="99.99" step="0.0001" value={value} onChange={e => setValue(e.target.value)} /></div><Button type="submit" disabled={busy}>Salvar</Button></form></section>;
}
