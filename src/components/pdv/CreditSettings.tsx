import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { storesQuery } from "@/lib/queries";
import { errMsg } from "@/lib/format";
import { MAX_LATE_FEE_PERCENT, MAX_MONTHLY_INTEREST_PERCENT } from "@/lib/credit-terms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CreditSettings({ company }: { company: string }) {
  const stores = useQuery(storesQuery(company));
  const qc = useQueryClient();
  const settings = useQuery({
    queryKey: ["credit-settings", company],
    queryFn: async () => {
      const r = await supabase.from("store_credit_settings").select("*").eq("company_id", company);
      if (r.error) throw r.error;
      return r.data;
    },
  });
  const profile = useQuery({
    queryKey: ["company-profile", company],
    queryFn: async () =>
      (
        await supabase
          .from("company_business_profiles")
          .select("feature_overrides")
          .eq("company_id", company)
          .maybeSingle()
      ).data,
  });
  const [punctuality, setPunctuality] = useState("0");
  useEffect(() => {
    const overrides = profile.data?.feature_overrides as Record<string, unknown> | undefined;
    if (typeof overrides?.["credit_punctuality_percent"] === "number")
      setPunctuality(String(overrides["credit_punctuality_percent"]));
  }, [profile.data]);
  const savePunctuality = useMutation({
    mutationFn: async () => {
      const overrides =
        profile.data?.feature_overrides && typeof profile.data.feature_overrides === "object"
          ? (profile.data.feature_overrides as Record<string, unknown>)
          : {};
      const { error } = await supabase
        .from("company_business_profiles")
        .update({
          feature_overrides: {
            ...overrides,
            credit_punctuality_percent: Math.max(0, Math.min(100, Number(punctuality) || 0)),
          } as never,
        })
        .eq("company_id", company);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["company-profile", company] });
      toast.success("Acréscimo do fiado salvo para novas vendas");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <section className="mt-6 rounded-2xl border bg-card p-5">
      <h2 className="font-semibold">Fiado: preço a prazo, multa e juros</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Exemplo: compra de R$ 100 com acréscimo de 25% tem preço a prazo de R$ 125. Pagando até o
        vencimento, o cliente paga R$ 100 (desconto de pontualidade). Atrasado, paga R$ 125 +
        multa de até {MAX_LATE_FEE_PERCENT}% (limite do CDC) + juros de mora de até{" "}
        {MAX_MONTHLY_INTEREST_PERCENT}% ao mês. Informe essas condições ao cliente na venda.
      </p>
      <form
        className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          savePunctuality.mutate();
        }}
      >
        <div>
          <Label htmlFor="punctuality-percent">
            Acréscimo do fiado / desconto de pontualidade (%)
          </Label>
          <Input
            id="punctuality-percent"
            type="number"
            min="0"
            max="100"
            step="0.01"
            className="w-40"
            value={punctuality}
            onChange={(e) => setPunctuality(e.target.value)}
          />
        </div>
        <Button disabled={savePunctuality.isPending}>Salvar acréscimo</Button>
      </form>
      <div className="mt-4 space-y-4">
        {stores.data?.map((s) => (
          <StoreTerms
            key={s.id + JSON.stringify(settings.data?.find((t) => t.store_id === s.id))}
            company={company}
            store={s.id}
            name={s.name}
            terms={settings.data?.find((t) => t.store_id === s.id)}
            onSaved={() => qc.invalidateQueries({ queryKey: ["credit-settings", company] })}
          />
        ))}
      </div>
    </section>
  );
}

function StoreTerms({
  company,
  store,
  name,
  terms,
  onSaved,
}: {
  company: string;
  store: string;
  name: string;
  terms?: { daily_interest_percent: number; late_fee_percent: number; grace_days: number } | undefined;
  onSaved: () => void;
}) {
  const [monthly, setMonthly] = useState(
    String(Math.round((terms?.daily_interest_percent ?? 0) * 30 * 10000) / 10000),
  );
  const [fee, setFee] = useState(String(terms?.late_fee_percent ?? 0));
  const [grace, setGrace] = useState(String(terms?.grace_days ?? 0));
  const save = useMutation({
    mutationFn: async () => {
      const r = await supabase.from("store_credit_settings").upsert({
        store_id: store,
        company_id: company,
        daily_interest_percent:
          Math.min(Math.max(0, Number(monthly) || 0), MAX_MONTHLY_INTEREST_PERCENT) / 30,
        late_fee_percent: Math.min(Math.max(0, Number(fee) || 0), MAX_LATE_FEE_PERCENT),
        grace_days: Number(grace),
        updated_at: new Date().toISOString(),
      });
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      onSaved();
      toast.success("Condições do fiado salvas para novas vendas");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <form
      className="rounded-xl border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <h3 className="mb-3 font-medium">{name}</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor={`fee-${store}`}>Multa por atraso (%) — máx. {MAX_LATE_FEE_PERCENT}%</Label>
          <Input
            id={`fee-${store}`}
            type="number"
            min="0"
            max={MAX_LATE_FEE_PERCENT}
            step="0.01"
            required
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`monthly-${store}`}>
            Juros de mora (% ao mês) — máx. {MAX_MONTHLY_INTEREST_PERCENT}%
          </Label>
          <Input
            id={`monthly-${store}`}
            type="number"
            min="0"
            max={MAX_MONTHLY_INTEREST_PERCENT}
            step="0.01"
            required
            value={monthly}
            onChange={(e) => setMonthly(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`grace-${store}`}>Dias de tolerância</Label>
          <Input
            id={`grace-${store}`}
            type="number"
            min="0"
            max="365"
            step="1"
            required
            value={grace}
            onChange={(e) => setGrace(e.target.value)}
          />
        </div>
      </div>
      <Button className="mt-3" disabled={save.isPending}>
        Salvar condições de {name}
      </Button>
    </form>
  );
}
