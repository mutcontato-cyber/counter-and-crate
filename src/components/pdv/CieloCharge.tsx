import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { brl, errMsg } from "@/lib/format";
import { checkoutAccounts } from "@/lib/payment-providers";
import { cieloCharge, cieloChargeCancel, cieloChargeStatus } from "@/lib/cielo.functions";
import type { PdvPayment } from "@/lib/pdv-model";

type Props = { company: string; sessionId: string; saleToken: string; modality: "debito" | "credito"; amount: number; payments: PdvPayment[]; userId: string; supervisor: boolean; disabled: boolean; onConfirmed: (payments: PdvPayment[]) => void };

/** Sends the charge to the Cielo terminal and adds it to the sale only after Cielo confirms payment. */
export function CieloCharge({ company, sessionId, saleToken, modality, amount, payments, userId, supervisor, disabled, onConfirmed }: Props) {
  const qc = useQueryClient();
  const charge = useServerFn(cieloCharge); const check = useServerFn(cieloChargeStatus); const cancel = useServerFn(cieloChargeCancel);
  const setup = useQuery({ queryKey: ["cielo-checkout", company], queryFn: async () => {
    const [a, x, t] = await Promise.all([
      supabase.from("payment_accounts").select("id,provider,display_name,status,active,methods,is_default,environment").eq("company_id", company).eq("provider", "cielo"),
      supabase.from("payment_operator_access").select("account_id,user_id").eq("company_id", company),
      supabase.from("payment_terminals").select("id,account_id,label,serial_number,logical_number,active").eq("company_id", company).eq("active", true),
    ]);
    if (a.error) throw a.error; if (x.error) throw x.error; if (t.error) throw t.error;
    return { accounts: a.data ?? [], access: x.data ?? [], terminals: t.data ?? [] };
  } });
  const txKey = ["cielo-tx", sessionId, saleToken];
  const txs = useQuery({ queryKey: txKey, refetchInterval: q => (q.state.data ?? []).some(t => t.status === "aguardando") ? 3000 : false, queryFn: async () => {
    const r = await supabase.from("payment_transactions").select("id,amount,method,status,sale_id,environment,created_at").eq("session_id", sessionId).eq("sale_token", saleToken).in("method", ["debito", "credito"]).order("created_at", { ascending: false }).limit(10);
    if (r.error) throw r.error; return r.data ?? [];
  } });
  const account = setup.data ? checkoutAccounts(setup.data.accounts, modality, setup.data.access, userId, supervisor)[0] : undefined;
  const terminals = (setup.data?.terminals ?? []).filter(t => t.account_id === account?.id);
  const [terminal, setTerminal] = useState("");
  const pending = (txs.data ?? []).find(t => t.status === "aguardando");
  const inCart = new Set(payments.map(p => p.transaction_id).filter(Boolean));
  const unused = (txs.data ?? []).filter(t => t.status === "confirmado" && !t.sale_id && !inCart.has(t.id));

  // Poll Cielo while a charge is waiting; the server decides whether it was paid.
  useEffect(() => { if (!pending) return; const id = setInterval(() => { check({ data: { companyId: company, transactionId: pending.id } }).then(r => { if (r.status !== "aguardando") { qc.invalidateQueries({ queryKey: txKey }); if (r.status === "confirmado") toast.success("Pagamento confirmado pela Cielo"); else toast.error("Cobrança não concluída na Cielo"); } }).catch(() => {}); }, 4000); return () => clearInterval(id); }, [pending?.id]);
  // Add confirmed charges to the sale automatically.
  useEffect(() => { if (unused.length && !disabled) onConfirmed([...payments, ...unused.map(t => ({ method: (t.method === "debito" ? "debito_manual" : "credito_manual") as PdvPayment["method"], amount: Number(t.amount), transaction_id: t.id }))]); }, [unused.map(t => t.id).join(), disabled]);

  const start = useMutation({ mutationFn: () => charge({ data: { companyId: company, sessionId, accountId: account!.id, modality, amount, ...(terminal ? { terminalId: terminal } : {}) } }), onSuccess: r => { toast.info(r.environment === "teste" ? "Pedido criado no ambiente de testes da Cielo" : "Cobrança enviada para a maquininha"); qc.invalidateQueries({ queryKey: txKey }); }, onError: e => toast.error(errMsg(e)) });
  const stop = useMutation({ mutationFn: (id: string) => cancel({ data: { companyId: company, transactionId: id } }), onSuccess: () => { toast.info("Cobrança cancelada"); qc.invalidateQueries({ queryKey: txKey }); }, onError: e => toast.error(errMsg(e)) });

  if (!account) return null;
  return <section aria-label="Cobrar na Cielo" className="rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm">
    <p className="font-semibold">Cobrar na maquininha Cielo</p>
    {account.environment === "teste" && <p className="mt-1 text-xs text-warning-foreground">Ambiente de testes: a maquininha física não recebe a cobrança e o pedido fica aguardando. Use para conferir a comunicação.</p>}
    {pending ? <div role="status" className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <span className="min-w-0">Aguardando pagamento de <b>{brl(Number(pending.amount))}</b> na maquininha…</span>
      <Button type="button" size="sm" variant="outline" disabled={stop.isPending} onClick={() => stop.mutate(pending.id)}>Cancelar cobrança</Button>
    </div> : <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      {terminals.length > 0 && <div><Label htmlFor="cielo-terminal">Maquininha</Label><select id="cielo-terminal" value={terminal} onChange={e => setTerminal(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2"><option value="">Todas as maquininhas da loja</option>{terminals.map(t => <option key={t.id} value={t.id} disabled={!t.logical_number}>{t.label || t.serial_number}{t.logical_number ? "" : " (sem número lógico)"}</option>)}</select></div>}
      <Button type="button" disabled={disabled || amount <= 0 || start.isPending} onClick={() => start.mutate()}>{start.isPending ? "Enviando…" : `Cobrar ${brl(amount)} no ${modality === "debito" ? "débito" : "crédito"}`}</Button>
    </div>}
    <p className="mt-2 text-xs text-muted-foreground">O pagamento só entra na venda quando a Cielo confirmar. Para registrar sem a Cielo, use o botão + acima.</p>
  </section>;
}
