import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, TrendingDown, TrendingUp } from "lucide-react";
import { useCompany } from "@/hooks/use-company";
import { expensesQuery, allocationBaseQuery, financeSettingsQuery } from "@/lib/expense-queries";
import {
  calculateProductProfit,
  allocationWeight,
  effectiveUnits,
  effectiveTax,
  expenseShares,
} from "@/lib/product-profit";
import { brl, qty } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  productId?: string | undefined;
  saleUnit?: string | undefined;
  margin: string;
  onMargin: (v: string) => void;
  cost: string;
  onCost: (v: string) => void;
  price: string;
  onPrice: (v: string) => void;
  active: boolean;
  units: string;
  tax: string;
  usesDefaultTax: boolean;
  /** Percentual manual de rateio dos custos fixos; vazio = automático. */
  expenseShare: string;
  onExpenseShare: (v: string) => void;
  onTax: (v: string) => void;
  onUsesDefaultTax: (v: boolean) => void;
};

const MARGIN_PRESETS = [10, 20, 30, 40, 50];

function parseNumber(value: string): number | null {
  if (!value.trim()) return null;
  const normalized = value.includes(",") ? value.replace(/\./g, "").replace(",", ".") : value;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function MoneyInput({
  id,
  label,
  hint,
  value,
  onChange,
  required,
  highlight,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          R$
        </span>
        <Input
          id={id}
          required={required}
          inputMode="decimal"
          placeholder="0,00"
          className={cn("pl-10 tabular", highlight && "border-primary/60 font-semibold")}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ProductProfit({
  productId,
  saleUnit = "UN",
  margin,
  onMargin,
  cost,
  onCost,
  price,
  onPrice,
  active,
  units,
  tax,
  usesDefaultTax,
  expenseShare,
  onExpenseShare,
  onTax,
  onUsesDefaultTax,
}: Props) {
  const company = useCompany();
  const expenses = useQuery(expensesQuery(company.company_id));
  const base = useQuery(allocationBaseQuery(company.company_id));
  const settings = useQuery(financeSettingsQuery(company.company_id));
  const total = (expenses.data ?? [])
    .filter((e) => e.active)
    .reduce((s, e) => s + Number(e.monthly_amount), 0);
  const stock = productId ? (base.data?.stock.get(productId) ?? 0) : 0;
  const forecast = parseNumber(units);
  const u = effectiveUnits(stock, forecast);
  const c = parseNumber(cost);
  const salePrice = parseNumber(price) ?? 0;
  const taxPercent = effectiveTax(usesDefaultTax, settings.data?.defaultTax ?? 0, parseNumber(tax) ?? 0);
  const others = (base.data?.total ?? 0) - (productId ? (base.data?.weights.get(productId) ?? 0) : 0);
  // Rateio dos custos fixos em percentual: manual quando informado, senão o
  // automático conforme o valor deste produto entre os demais (quem tem
  // percentual manual sai da divisão e o restante é repartido).
  const shareFor = (nextCost: number | null, manualShare: number | null) => {
    const weights = new Map(base.data?.weights ?? []);
    const key = productId ?? "__novo__";
    weights.set(key, allocationWeight(active, nextCost, u));
    const manual = new Map(base.data?.manualShares ?? []);
    if (manualShare != null) manual.set(key, manualShare);
    else manual.delete(key);
    return expenseShares(weights, manual).get(key) ?? 0;
  };
  const manualShare = parseNumber(expenseShare);
  const sharePercent = shareFor(c, manualShare);
  const result = calculateProductProfit({
    monthlyExpenses: total,
    totalWeight: others + allocationWeight(active, c, u),
    active,
    units: u,
    purchaseCost: c,
    taxPercent,
    salePrice,
    targetMarginPercent: parseNumber(margin),
    sharePercentOverride: sharePercent,
  });
  const ready = expenses.isSuccess && base.isSuccess && settings.isSuccess;

  // Margem e preço são a mesma informação vista de dois lados: mexeu no
  // preço (ou no custo/imposto), a margem acompanha; mexeu na margem, o
  // preço é recalculado para entregar aquela margem.
  const compute = (overrides: {
    cost?: number | null;
    price?: number;
    margin?: number | null;
    taxPercent?: number;
    expenseShare?: number | null;
  }) => {
    const nextCost = overrides.cost !== undefined ? overrides.cost : c;
    const nextShare =
      overrides.expenseShare !== undefined ? overrides.expenseShare : manualShare;
    return calculateProductProfit({
      monthlyExpenses: total,
      totalWeight: others + allocationWeight(active, nextCost, u),
      active,
      units: u,
      purchaseCost: nextCost,
      taxPercent: overrides.taxPercent ?? taxPercent,
      salePrice: overrides.price ?? salePrice,
      targetMarginPercent: overrides.margin !== undefined ? overrides.margin : parseNumber(margin),
      sharePercentOverride: shareFor(nextCost, nextShare),
    });
  };
  const formatPercent = (value: number) =>
    String(Math.round(value * 100) / 100).replace(".", ",");
  const syncMarginFromPrice = (next: ReturnType<typeof compute>) => {
    const actual = next.margin ?? next.grossMargin;
    if (actual != null) onMargin(formatPercent(actual));
  };
  const handleCost = (value: string) => {
    onCost(value);
    const nextCost = parseNumber(value);
    if (salePrice > 0 && nextCost != null) syncMarginFromPrice(compute({ cost: nextCost }));
    else if (parseNumber(margin) != null && nextCost != null) {
      const suggested = compute({ cost: nextCost }).suggestedPrice;
      if (suggested != null) onPrice(String(suggested));
    }
  };
  const handlePrice = (value: string) => {
    onPrice(value);
    const nextPrice = parseNumber(value);
    if (nextPrice != null && nextPrice > 0 && c != null)
      syncMarginFromPrice(compute({ price: nextPrice }));
  };
  const handleMargin = (value: string) => {
    onMargin(value);
    const nextMargin = parseNumber(value);
    if (nextMargin != null && c != null) {
      const suggested = compute({ margin: nextMargin }).suggestedPrice;
      if (suggested != null) onPrice(String(suggested));
    }
  };
  const handleExpenseShare = (value: string) => {
    onExpenseShare(value);
    const nextShare = parseNumber(value);
    if (c == null) return;
    if (parseNumber(margin) != null) {
      const suggested = compute({ expenseShare: nextShare }).suggestedPrice;
      if (suggested != null) onPrice(String(suggested));
    } else if (salePrice > 0) {
      syncMarginFromPrice(compute({ expenseShare: nextShare }));
    }
  };
  const handleTax = (value: string) => {
    onTax(value);
    const nextTax = parseNumber(value);
    if (nextTax != null && salePrice > 0 && c != null)
      syncMarginFromPrice(compute({ taxPercent: nextTax }));
  };

  const hasSale = c != null && salePrice > 0;
  // Com rateio de despesas mostramos o lucro líquido estimado; sem ele
  // (produto novo, sem estoque nem previsão) mostramos o ganho da venda
  // antes das despesas da loja, em vez de deixar o campo vazio.
  const gain = result.profit ?? result.grossProfit;
  const gainMargin = result.profit != null ? result.margin : result.grossMargin;
  const loss = gain != null && gain < 0;
  const thin = !loss && gainMargin != null && gainMargin < 10;
  const breakdown = hasSale
    ? [
        { label: `Custo de compra (${salePrice > 0 ? (((c ?? 0) / salePrice) * 100).toFixed(0) : 0}% do preço)`, value: c ?? 0, className: "bg-muted-foreground/50" },
        ...(result.tax > 0
          ? [{ label: `Imposto (${taxPercent}%)`, value: result.tax, className: "bg-warning" }]
          : []),
        ...(result.overhead != null && result.overhead > 0
          ? [{ label: `Custos fixos (rateio de ${formatPercent(sharePercent)}%)`, value: result.overhead, className: "bg-chart-4" }]
          : []),
        {
          label: loss ? "Prejuízo" : "Seu lucro",
          value: Math.abs(gain ?? 0),
          className: loss ? "bg-destructive" : "bg-success",
        },
      ]
    : [];

  return (
    <section className="min-w-0">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Preço e lucro</h2>
        <Button asChild type="button" variant="outline" size="sm">
          <Link to="/financeiro">Imposto padrão e despesas</Link>
        </Button>
      </div>
      <p className="mb-5 text-sm text-muted-foreground">
        Informe o custo e o preço: o sistema mostra na hora quanto você ganha em cada venda.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyInput
          id="product-cost"
          label={`Custo de compra (por ${saleUnit})`}
          hint="Quanto você paga por cada unidade que vende."
          value={cost}
          onChange={handleCost}
        />
        <MoneyInput
          id="sale-price"
          label={`Preço de venda (por ${saleUnit}) *`}
          hint="Preço que o cliente paga no caixa."
          value={price}
          onChange={handlePrice}
          required
          highlight
        />
        <div className="space-y-2">
          <Label htmlFor="target-margin">Margem de lucro (%)</Label>
          <Input
            id="target-margin"
            inputMode="decimal"
            placeholder="Ex.: 30"
            className="tabular"
            value={margin}
            onChange={(e) => handleMargin(e.target.value)}
          />
          <div className="flex flex-wrap gap-1.5">
            {MARGIN_PRESETS.map((preset) => (
              <Button
                key={preset}
                type="button"
                size="sm"
                variant={parseNumber(margin) === preset ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => handleMargin(String(preset))}
              >
                {preset}%
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Margem e preço andam juntos: mudou o preço, a margem atualiza; mudou a margem, o
            preço é recalculado. Com 30%, de cada R$ 100 vendidos sobram R$ 30 depois de custo,
            imposto e despesas.
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="pricing-tax">Imposto sobre a venda (%)</Label>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch
                checked={!usesDefaultTax}
                onCheckedChange={(v) => {
                  onUsesDefaultTax(!v);
                  if (v) onTax(String(settings.data?.defaultTax ?? 0));
                }}
                aria-label="Usar imposto próprio"
              />
              Imposto próprio
            </label>
          </div>
          <Input
            id="pricing-tax"
            inputMode="decimal"
            className="tabular"
            disabled={usesDefaultTax}
            value={usesDefaultTax ? String(settings.data?.defaultTax ?? 0) : tax}
            onChange={(e) => handleTax(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {usesDefaultTax ? "Usando o imposto padrão do Financeiro. " : ""}
            {salePrice > 0
              ? `${taxPercent}% sobre ${brl(salePrice)} = ${brl(result.tax)} de imposto por venda, já descontado do lucro.`
              : "Percentual sobre o preço de venda, já descontado do lucro."}
          </p>
          {parseNumber(margin) != null && taxPercent + (parseNumber(margin) ?? 0) >= 100 && (
            <p className="text-xs font-medium text-destructive">
              Imposto + margem somam 100% ou mais: nenhum preço entrega essa margem. Reduza a
              margem ou o imposto.
            </p>
          )}
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="expense-share">Rateio dos custos fixos (%)</Label>
            {manualShare != null ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => handleExpenseShare("")}
              >
                Voltar ao automático
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">automático</span>
            )}
          </div>
          <Input
            id="expense-share"
            inputMode="decimal"
            className="tabular"
            placeholder={formatPercent(sharePercent)}
            value={expenseShare}
            onChange={(e) => handleExpenseShare(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {total > 0
              ? `Este produto carrega ${formatPercent(sharePercent)}% dos ${brl(total)} de custos fixos do mês = ${brl(result.monthlyShare)}/mês${result.overhead != null ? `, ou ${brl(result.overhead)} em cada venda repassado ao cliente` : ""}. Quem não tem percentual manual divide o restante automaticamente conforme o valor de cada produto.`
              : "Cadastre os custos fixos em Custos mensais para ratear entre os produtos. Quem não tem percentual manual divide o restante automaticamente."}
          </p>
        </div>
        <div className="space-y-2">
          <Label>Custo de compra no preço</Label>
          <p className="flex h-10 items-center rounded-md border bg-muted/40 px-3 text-sm tabular">
            {hasSale
              ? `${brl(c ?? 0)} = ${(((c ?? 0) / salePrice) * 100).toFixed(1).replace(".", ",")}% do preço de venda`
              : "Informe custo e preço para ver o percentual."}
          </p>
          <p className="text-xs text-muted-foreground">
            Quanto do preço é só o custo do produto, antes de imposto, custos fixos e lucro.
          </p>
        </div>
      </div>

      {!ready ? (
        <p role="status" className="mt-5 text-sm text-muted-foreground">
          {expenses.isError || base.isError || settings.isError
            ? "Não foi possível consultar as despesas da loja."
            : "Consultando despesas da loja…"}
        </p>
      ) : !hasSale ? (
        <div className="mt-5 rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
          {c == null
            ? "Informe o custo de compra para ver quanto você ganha em cada venda."
            : "Informe o preço de venda para ver quanto você ganha em cada venda."}
        </div>
      ) : (
        <div
          className={cn(
            "mt-5 rounded-xl border p-5",
            loss
              ? "border-destructive/50 bg-destructive/5"
              : thin
                ? "border-warning/60 bg-warning/5"
                : "border-success/40 bg-success/5",
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-sm font-medium">
                {loss ? (
                  <TrendingDown className="size-4 text-destructive" />
                ) : thin ? (
                  <AlertTriangle className="size-4 text-warning" />
                ) : (
                  <TrendingUp className="size-4 text-success" />
                )}
                {loss
                  ? "Você perde em cada venda"
                  : result.profit != null
                    ? "Você ganha em cada venda"
                    : "Você ganha em cada venda (antes das despesas da loja)"}
              </p>
              <p
                className={cn(
                  "mt-1 text-3xl font-bold tabular",
                  loss ? "text-destructive" : "text-success",
                )}
              >
                {gain == null ? "—" : brl(gain)}
                {gainMargin != null && (
                  <span className="ml-2 text-base font-medium text-muted-foreground">
                    {gainMargin.toFixed(1).replace(".", ",")}% do preço
                  </span>
                )}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {loss
                  ? "O preço não cobre custo, imposto e despesas. Aumente o preço ou renegocie o custo."
                  : thin
                    ? "Margem apertada: qualquer desconto ou aumento de custo vira prejuízo."
                    : "Margem saudável para este item."}
                {result.markup != null &&
                  ` Markup sobre o custo: ${result.markup.toFixed(0)}%.`}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Preço mínimo sem prejuízo</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular">
                  {result.breakEven == null ? "—" : brl(result.breakEven)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  Preço da margem atual
                </dt>
                <dd className="mt-0.5 flex items-center gap-2 text-lg font-semibold tabular">
                  {result.suggestedPrice == null ? "—" : brl(result.suggestedPrice)}
                  {result.suggestedPrice != null &&
                    Math.abs(result.suggestedPrice - salePrice) >= 0.01 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => onPrice(String(result.suggestedPrice))}
                      >
                        Usar este preço
                      </Button>
                    )}
                </dd>
              </div>
              {result.monthlyProfit != null && u != null && (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">
                    Vendendo {qty(u)} un. no mês, lucro estimado de
                  </dt>
                  <dd className="mt-0.5 text-lg font-semibold tabular">
                    {brl(result.monthlyProfit)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <div className="mt-5">
            <p className="mb-2 text-sm font-medium">Para onde vai cada venda de {brl(salePrice)}</p>
            <div
              className="flex h-4 w-full overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={breakdown
                .map((part) => `${part.label}: ${brl(part.value)}`)
                .join(", ")}
            >
              {breakdown.map((part) => (
                <div
                  key={part.label}
                  className={part.className}
                  style={{ width: `${Math.min(100, (part.value / salePrice) * 100)}%` }}
                />
              ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
              {breakdown.map((part) => (
                <li key={part.label} className="flex items-center gap-2">
                  <span className={cn("size-2.5 rounded-full", part.className)} />
                  <span className="text-muted-foreground">{part.label}</span>
                  <strong className="font-medium tabular">{brl(part.value)}</strong>
                  <span className="text-muted-foreground tabular">
                    ({((part.value / salePrice) * 100).toFixed(0)}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

    </section>
  );
}
