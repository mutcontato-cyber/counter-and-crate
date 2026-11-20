import { createFileRoute, Link } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { companyQuery, useCompany } from '@/hooks/use-company';
import { expensesQuery, activeProductCountQuery } from '@/lib/expense-queries';
import { can } from '@/lib/roles';
import { brl } from '@/lib/format';
import { PageHeader } from '@/components/app/AppShell';
import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';

export const Route = createFileRoute('/_authenticated/_app/financeiro')({
  head: () => ({ meta: [{ title: 'Financeiro — Gôndola' }, { name: 'description', content: 'Relatório de despesas mensais e distribuição de custos entre produtos.' }, { property: 'og:title', content: 'Financeiro — Gôndola' }, { property: 'og:description', content: 'Resumo financeiro das despesas recorrentes cadastradas.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  loader: async ({ context }) => { const c = await context.queryClient.ensureQueryData(companyQuery); if (!c.company_id || !can(c.roles, 'manage_master')) return; await Promise.all([context.queryClient.ensureQueryData(expensesQuery(c.company_id)), context.queryClient.ensureQueryData(activeProductCountQuery(c.company_id))]); },
  component: FinanceGate,
});
function FinanceGate() { const c = useCompany(); return can(c.roles, 'manage_master') ? <FinanceReport /> : <><PageHeader title="Financeiro" /><p className="text-muted-foreground">Somente o proprietário pode acessar este relatório de custos.</p></>; }
function FinanceReport() {
  const c = useCompany();
  const { data: expenses } = useSuspenseQuery(expensesQuery(c.company_id));
  const { data: count } = useSuspenseQuery(activeProductCountQuery(c.company_id));
  const rows = expenses.filter(e => e.active).sort((a,b) => Number(b.monthly_amount) - Number(a.monthly_amount));
  const total = rows.reduce((s,e) => s + Number(e.monthly_amount), 0);
  return <><PageHeader title="Financeiro" description="Relatório de despesas recorrentes" actions={<Button asChild><Link to="/custos">Custos mensais <ArrowRight /></Link></Button>} />
    <dl className="grid gap-6 border-y py-6 sm:grid-cols-3">{[['Despesas mensais',brl(total)],['Produtos ativos',String(count)],['Rateio mensal por produto',count ? brl(total/count) : '—']].map(([k,v])=><div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="mt-2 text-2xl font-semibold">{v}</dd></div>)}</dl>
    <section className="mt-8"><h2 className="mb-4 text-lg font-semibold">Composição das despesas</h2><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-muted-foreground"><th className="py-3 text-left font-medium">Despesa</th><th className="py-3 text-right font-medium">Valor mensal</th><th className="py-3 text-right font-medium">Participação</th></tr></thead><tbody>{rows.map(e=><tr key={e.id} className="border-b"><td className="py-4 pr-4 break-words">{e.name}</td><td className="py-4 text-right tabular-nums">{brl(e.monthly_amount)}</td><td className="py-4 text-right tabular-nums">{total ? (Number(e.monthly_amount)/total*100).toFixed(1) : '0,0'}%</td></tr>)}{!rows.length && <tr><td colSpan={3} className="py-8 text-muted-foreground">Nenhuma despesa mensal cadastrada.</td></tr>}</tbody><tfoot><tr className="font-semibold"><td className="py-4">Total mensal</td><td className="py-4 text-right">{brl(total)}</td><td className="py-4 text-right">{total ? '100%' : '—'}</td></tr></tfoot></table></div></section>
  </>;
}