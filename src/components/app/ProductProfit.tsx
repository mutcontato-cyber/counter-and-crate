import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useCompany } from '@/hooks/use-company';
import { expensesQuery, activeProductCountQuery } from '@/lib/expense-queries';
import { calculateProductProfit } from '@/lib/product-profit';
import { brl } from '@/lib/format';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
export function ProductProfit({ cost, price, active, savedActive, units, tax, onUnits, onTax }: { cost: string; price: string; active: boolean; savedActive: boolean; units: string; tax: string; onUnits: (v: string) => void; onTax: (v: string) => void }) {
  const company = useCompany();
  const expenses = useQuery(expensesQuery(company.company_id));
  const count = useQuery(activeProductCountQuery(company.company_id));
  const total = (expenses.data ?? []).filter(e => e.active).reduce((s, e) => s + Number(e.monthly_amount), 0);
  const result = calculateProductProfit({ monthlyExpenses: total, activeProducts: (count.data ?? 0) + Number(active) - Number(savedActive), active, units: units ? Number(units) : null, purchaseCost: cost.trim() ? Number(cost) : null, taxPercent: Number(tax), salePrice: Number(price) });
  const ready = expenses.isSuccess && count.isSuccess;
  return <section className="min-w-0 border-t pt-6"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Custo e lucro estimado</h2><Button asChild type="button" variant="outline"><Link to="/custos">Despesas mensais</Link></Button></div>
    <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="monthly-units">Quantidade prevista de vendas / mês</Label><Input id="monthly-units" type="number" min="0.001" step="0.001" value={units} onChange={e => onUnits(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="pricing-tax">Imposto sobre venda (%)</Label><Input id="pricing-tax" type="number" min="0" max="100" step="0.0001" value={tax} onChange={e => onTax(e.target.value)} /></div></div>
    {!ready ? <p role="status" className="mt-4 text-sm text-muted-foreground">{expenses.isError || count.isError ? 'Não foi possível consultar as despesas.' : 'Consultando despesas…'}</p> : <><dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">{[['Despesas mensais da empresa', total], ['Parcela mensal deste produto', result.monthlyShare], ['Despesa por unidade', result.overhead], ['Imposto por unidade', result.tax], ['Custo total por unidade', result.totalCost], ['Preço mínimo sem prejuízo', result.breakEven]].map(([label, value]) => <div key={String(label)}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 text-lg font-semibold">{value == null ? '—' : brl(Number(value))}</dd></div>)}</dl><div className={`mt-5 border-t pt-4 ${result.profit != null && result.profit < 0 ? 'text-destructive' : 'text-foreground'}`}><p className="text-sm">{result.profit != null && result.profit < 0 ? 'Prejuízo estimado por unidade' : 'Lucro estimado por unidade'}</p><p className="mt-1 text-2xl font-semibold">{result.profit == null ? '—' : brl(result.profit)} <span className="text-sm font-normal">{result.margin == null ? '' : `(${result.margin.toFixed(2)}%)`}</span></p>{result.profit == null && <p className="mt-2 text-sm text-muted-foreground">Falta informar custo de compra ou quantidade mensal prevista.</p>}</div></>}
  </section>;
}