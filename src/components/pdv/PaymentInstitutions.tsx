import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { checkoutAccounts, PROVIDERS, MODALITY_LABELS, type PayModality } from "@/lib/payment-providers";
export function PaymentInstitutions({ company, modality, userId, supervisor }: { company: string; modality: PayModality; userId: string; supervisor: boolean }) {
  const q = useQuery({ queryKey: ["payment-checkout", company], queryFn: async () => {
    const [a, x] = await Promise.all([supabase.from("payment_accounts").select("id,provider,display_name,status,active,methods,is_default").eq("company_id", company), supabase.from("payment_operator_access").select("account_id,user_id").eq("company_id", company)]);
    if (a.error) throw a.error; if (x.error) throw x.error; return { accounts: a.data ?? [], access: x.data ?? [] };
  } });
  const list = q.data ? checkoutAccounts(q.data.accounts, modality, q.data.access, userId, supervisor) : [];
  return <section aria-label="Como deseja receber?" className="rounded-xl border p-3">
    <p className="text-sm font-semibold">Como deseja receber?</p>
    {list.length ? <div className="mt-2 grid gap-2 sm:grid-cols-2">{list.map(a => <div key={a.id} className="rounded-lg border p-3 text-sm"><b>{a.display_name}</b><p className="text-xs text-muted-foreground">{PROVIDERS.find(p => p.id === a.provider)?.name} · {a.methods.map(m => MODALITY_LABELS[m as PayModality]).join(" | ")}</p></div>)}</div>
      : <p className="mt-1 text-xs text-muted-foreground">Nenhuma instituição conectada para {MODALITY_LABELS[modality]}. Confira o valor no terminal ou no aplicativo da instituição antes de registrar este recebimento manual.</p>}
  </section>;
}
