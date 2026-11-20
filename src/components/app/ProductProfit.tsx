import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useCompany } from '@/hooks/use-company';
import { expensesQuery, allocationBaseQuery, financeSettingsQuery } from '@/lib/expense-queries';
import { calculateProductProfit, allocationWeight, effectiveUnits, effectiveTax } from '@/lib/product-profit';
import { brl, qty } from '@/lib/format';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
type Props = { productId?: string | undefined; margin: string; onMargin: (v: string) => void; cost: string; onCost: (v: string) => void; price: string; onPrice: (v: string) => void; active: boolean; units: string; tax: string; usesDefaultTax: boolean; onUnits: (v: string) => void; onTax: (v: string) => void; onUsesDefaultTax: (v: boolean) => void };
export function ProductProfit({ productId, margin, onMargin, cost, onCost, price, onPrice, active, units, tax, usesDefaultTax, onUnits, onTax, onUsesDefaultTax }: Props) {
  const company = useCompany();
  const expenses = useQuery(expensesQuery(company.company_id));
  const base = useQuery(allocationBaseQuery(company.company_id));
  const settings = useQuery(financeSettingsQuery(company.company_id));
  const total = (expenses.data ?? []).filter(e => e.active).reduce((s, e) => s + Number(e.monthly_amount), 0);
  const stock = productId ? base.data?.stock.get(productId) ?? 0 : 0;
  const u = effectiveUnits(stock, units ? Number(units) : null); const c = cost.trim() ? Number(cost) : null;
  const taxPercent = effectiveTax(usesDefaultTax, settings.data?.defaultTax ?? 0, Number(tax));
  const others = (base.data?.total ?? 0) - (productId ? base.data?.weights.get(productId) ?? 0 : 0);
  const result = calculateProductProfit({ monthlyExpenses: total, totalWeight: others + allocationWeight(active, c, u), active, units: u, purchaseCost: c, taxPercent, salePrice: Number(price), targetMarginPercent: margin.trim() ? Number(margin.replace(',', '.')) : null });
  const ready = expenses.isSuccess && base.isSuccess && settings.isSuccess;
  const loss = result.profit != null && result.profit < 0;
  return <section className="min-w-0 border-t pt-6"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Custo, preço e lucro</h2><Button asChild type="button" variant="outline"><Link to="/financeiro">Imposto padrão e despesas</Link></Button></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2"><Label htmlFor="product-cost">Custo de compra (R$)</Label><Input id="product-cost" type="number" min="0" step="0.0001" value={cost} onChange={e => onCost(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="sale-price">Preço de venda (R$) *</Label><Input id="sale-price" required type="number" min="0" step="0.01" value={price} onChange={e => onPrice(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="target-margin">Margem de lucro desejada (%)</Label><Input id="target-margin" type="number" min="0" max="99.99" step="0.01" value={margin} onChange={e => onMargin(e.target.value)} /></div>
      <div className="space-y-2"><div className="flex items-center justify-between gap-2"><Label htmlFor="pricing-tax">Imposto sobre venda (%)</Label><label className="flex items-center gap-2 text-sm text-muted-foreground"><Switch checked={!usesDefaultTax} onCheckedChange={v => { onUsesDefaultTax(!v); if (v) onTax(String(settings.data?.defaultTax ?? 0)); }} aria-label="Usar imposto próprio" />Imposto próprio</label></div>
        <Input id="pricing-tax" type="number" min="0" max="100" step="0.0001" disabled={usesDefaultTax} value={usesDefaultTax ? String(settings.data?.defaultTax ?? 0) : tax} onChange={e => onTax(e.target.value)} />
        {usesDefaultTax && <p className="text-xs text-muted-foreground">Usando o imposto padrão do Financeiro.</p>}</div>
    </div>
    {!ready ? <p role="status" className="mt-4 text-sm text-muted-foreground">{expenses.isError || base.isError || settings.isError ? 'Não foi possível consultar as despesas.' : 'Consultando despesas…'}</p> : <>
      <div className="mt-5 grid gap-4 border-t pt-4 sm:grid-cols-2">
        <div className={loss ? 'text-destructive' : ''}><p className="text-sm">{loss ? 'Prejuízo estimado por unidade' : 'Lucro estimado por unidade'}</p><p className="mt-1 text-2xl font-semibold">{result.profit == null ? '—' : brl(result.profit)} <span className="text-sm font-normal">{result.margin == null ? '' : `(${result.margin.toFixed(2)}%)`}</span></p></div>
        <div><p className="text-sm text-muted-foreground">Preço sugerido para a margem</p><p className="mt-1 text-2xl font-semibold">{result.suggestedPrice == null ? '—' : brl(result.suggestedPrice)}</p></div>
      </div>
      {result.profit == null && <p className="mt-2 text-sm text-muted-foreground">{c == null ? 'Informe o custo de compra.' : 'Sem estoque: dê entrada no estoque ou informe a quantidade prevista nos detalhes.'}</p>}
      <details className="mt-5 border-t pt-4"><summary className="cursor-pointer text-sm font-medium">Ver detalhes do cálculo</summary>
        <p className="mt-3 text-sm text-muted-foreground">A quantidade considerada é o estoque completo ({qty(stock)}). As despesas mensais são divididas pelo custo de compra × quantidade de cada produto.</p>
        <div className="mt-3 max-w-xs space-y-2"><Label htmlFor="monthly-units">Quantidade prevista (quando não houver estoque)</Label><Input id="monthly-units" type="number" min="0.001" step="0.001" value={units} onChange={e => onUnits(e.target.value)} /></div>
        <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">{([['Despesas mensais da empresa', total], [`Parcela deste produto (${result.sharePercent.toFixed(1)}%)`, result.monthlyShare], ['Despesa por unidade', result.overhead], [`Imposto por unidade (${taxPercent}%)`, result.tax], ['Custo total por unidade', result.totalCost], ['Preço mínimo sem prejuízo', result.breakEven]] as const).map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 text-lg font-semibold">{value == null ? '—' : brl(Number(value))}</dd></div>)}</dl>
      </details></>}
  </section>;
}
