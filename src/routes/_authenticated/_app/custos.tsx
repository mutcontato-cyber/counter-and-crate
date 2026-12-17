import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { companyQuery, useCompany } from '@/hooks/use-company';
import { expensesQuery, activeProductCountQuery, allocationBaseQuery } from '@/lib/expense-queries';
import { productsQuery } from '@/lib/queries';
import { TablePagination, usePagination } from '@/components/app/TablePagination';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { can } from '@/lib/roles';
import { brl, errMsg } from '@/lib/format';
import { PageHeader } from '@/components/app/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
export const Route = createFileRoute('/_authenticated/_app/custos')({
  head: () => ({ meta: [{ title: 'Custos mensais — MutPDV' }, { name: 'description', content: 'Despesas recorrentes e rateio mensal dos produtos.' }, { property: 'og:title', content: 'Custos mensais — MutPDV' }, { property: 'og:description', content: 'Controle custos recorrentes e rentabilidade estimada.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  loader: async ({ context }) => { const c = await context.queryClient.ensureQueryData(companyQuery); if (!c.company_id || !can(c.roles, 'manage_master')) return; await Promise.all([context.queryClient.ensureQueryData(expensesQuery(c.company_id)), context.queryClient.ensureQueryData(activeProductCountQuery(c.company_id))]); },
  component: CostsGate,
});
function CostsGate() { const c = useCompany(); return can(c.roles, 'manage_master') ? <Costs /> : <><PageHeader title="Custos mensais" /><p>Somente o proprietário pode acessar os custos.</p></>; }
function Costs() {
  const c = useCompany(); const qc = useQueryClient();
  const { data: expenses } = useSuspenseQuery(expensesQuery(c.company_id));
  const { data: count } = useSuspenseQuery(activeProductCountQuery(c.company_id));
  const [id, setId] = useState<string | null>(null); const [name, setName] = useState(''); const [amount, setAmount] = useState(''); const [busy, setBusy] = useState(false);
  const total = expenses.filter(e => e.active).reduce((s,e) => s + Number(e.monthly_amount), 0);
  async function refresh() { await qc.invalidateQueries({ queryKey: ['recurring-expenses'] }); }
  async function save(e: React.FormEvent) { e.preventDefault(); setBusy(true); try { const row = { company_id: c.company_id, name: name.trim(), monthly_amount: Number(amount), active: true }; const { error } = id ? await supabase.from('recurring_expenses').update(row).eq('id', id).eq('company_id', c.company_id) : await supabase.from('recurring_expenses').insert(row); if (error) throw error; await refresh(); setId(null); setName(''); setAmount(''); toast.success('Despesa salva'); } catch(e) { toast.error(errMsg(e)); } finally { setBusy(false); } }
  async function remove(id: string) { setBusy(true); try { const { error } = await supabase.from('recurring_expenses').update({ active: false }).eq('id', id).eq('company_id', c.company_id); if (error) throw error; await refresh(); } catch(e) { toast.error(errMsg(e)); } finally { setBusy(false); } }
  return <><PageHeader title="Custos mensais" /><dl className="mb-8 grid gap-6 border-b pb-6 sm:grid-cols-3">{[['Total mensal',brl(total)],['Produtos ativos',String(count)],['Rateio médio por produto', count ? brl(total/count) : '—']].map(([k,v]) => <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="mt-2 text-2xl font-semibold">{v}</dd></div>)}</dl>
  <form onSubmit={save} className="mb-8 flex flex-wrap items-end gap-4"><div className="min-w-0 flex-1 space-y-2"><Label htmlFor="expense-name">Despesa</Label><Input id="expense-name" required value={name} maxLength={150} onChange={e=>setName(e.target.value)} list="expense-types" /><datalist id="expense-types">{['Aluguel','Água','Luz','Internet','Funcionários','Contador'].map(n=><option key={n} value={n}/>)}</datalist></div><div className="space-y-2"><Label htmlFor="expense-amount">Valor mensal (R$)</Label><Input id="expense-amount" required type="number" min="0" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} /></div><Button disabled={busy} type="submit">{id ? <Save/> : <Plus/>}{id ? 'Salvar' : 'Adicionar despesa'}</Button>{id && <Button type="button" size="icon" variant="ghost" aria-label="Cancelar edição" onClick={()=>{setId(null);setName('');setAmount('');}}><X/></Button>}</form>
  <div className="divide-y border-y">{expenses.filter(e=>e.active).map(e=><div key={e.id} className="flex items-center gap-3 py-4"><span className="min-w-0 flex-1 break-words">{e.name}</span><span className="font-semibold">{brl(e.monthly_amount)}</span><Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={`Editar ${e.name}`} onClick={()=>{setId(e.id);setName(e.name);setAmount(String(e.monthly_amount));}}><Pencil/></Button><Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={`Remover ${e.name}`} onClick={()=>remove(e.id)}><Trash2/></Button></div>)}{!expenses.some(e=>e.active) && <p className="py-8 text-muted-foreground">Nenhuma despesa cadastrada.</p>}</div><ExpenseDistribution companyId={c.company_id} total={total} /></>;
}
function ExpenseDistribution({ companyId, total }: { companyId: string; total: number }) {
  const products = useQuery(productsQuery(companyId));
  const base = useQuery(allocationBaseQuery(companyId));
  const [q, setQ] = useState('');
  const rows = (products.data ?? [])
    .filter((product) => product.active)
    .map((product) => {
      const manual = base.data?.manualShares.get(product.id);
      const percent = base.data?.shares.get(product.id) ?? 0;
      return {
        id: product.id,
        description: product.description,
        code: product.internal_code,
        type: manual == null ? 'Automático' : manual === 0 ? 'Excluído' : 'Manual',
        percent,
        value: (total * percent) / 100,
      };
    })
    .filter((row) => !q || `${row.description} ${row.code}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.percent - a.percent || a.description.localeCompare(b.description));
  const pagination = usePagination(rows, 25);
  const distributedPercent = [...(base.data?.shares.values() ?? [])].reduce((sum, v) => sum + v, 0);
  const distributedValue = (total * distributedPercent) / 100;
  const undistributedPercent = Math.max(0, 100 - distributedPercent);
  const manualTotal = [...(base.data?.manualShares.values() ?? [])].reduce((sum, v) => sum + v, 0);
  const fmt = (value: number) => `${value.toFixed(2).replace('.', ',')}%`;
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold">Distribuição dos custos fixos por produto</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Quem ajuda a pagar as despesas da loja e em qual proporção. Percentual manual e 0% são
        definidos no cadastro de cada produto; os automáticos dividem o restante conforme o valor
        de cada um.
      </p>
      <dl className="mt-5 grid gap-6 border-y py-6 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Custos fixos mensais', brl(total)],
          ['Distribuído', `${fmt(distributedPercent)} · ${brl(distributedValue)}`],
          ['Ainda não distribuído', `${fmt(undistributedPercent)} · ${brl(total - distributedValue)}`],
          ['Percentuais manuais', fmt(manualTotal)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-2 text-xl font-semibold tabular">{value}</dd>
          </div>
        ))}
      </dl>
      {undistributedPercent > 0.01 && (
        <p className="mt-4 rounded-lg border border-warning/60 bg-warning/5 p-3 text-sm">
          {fmt(undistributedPercent)} dos custos fixos ({brl(total - distributedValue)}/mês)
          ainda não estão atribuídos a nenhum produto. Isso acontece quando todos estão com
          percentual manual ou excluídos somando menos de 100% — o restante não é redistribuído
          sozinho.
        </p>
      )}
      {manualTotal > 100.0001 && (
        <p className="mt-4 rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-sm font-medium text-destructive">
          Os percentuais manuais somam {fmt(manualTotal)}, acima de 100%. Ajuste no cadastro dos
          produtos.
        </p>
      )}
      <Input
        placeholder="Buscar produto ou código"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="mb-4 mt-6 max-w-sm"
      />
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead className="text-right">Percentual</TableHead>
              <TableHead className="text-right">Valor mensal</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.pageItems.map((row) => (
              <TableRow key={row.id} className={row.type === 'Excluído' ? 'opacity-50' : ''}>
                <TableCell>
                  <div className="font-medium">{row.description}</div>
                  <div className="text-xs text-muted-foreground">código {row.code}</div>
                </TableCell>
                <TableCell>
                  <Badge variant={row.type === 'Manual' ? 'default' : 'secondary'}>{row.type}</Badge>
                </TableCell>
                <TableCell className="tabular text-right">{fmt(row.percent)}</TableCell>
                <TableCell className="tabular text-right">{brl(row.value)}</TableCell>
              </TableRow>
            ))}
            {!rows.length && (
              <TableRow>
                <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                  Nenhum produto ativo encontrado.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="mt-4">
        <TablePagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          pageCount={pagination.pageCount}
          total={pagination.total}
          onPage={pagination.setPage}
          onPageSize={pagination.setPageSize}
          itemLabel="produtos"
        />
      </div>
    </section>
  );
}
