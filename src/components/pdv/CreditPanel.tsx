import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { creditQuery } from "@/lib/credit";
import { creditLosses } from "@/lib/financial-queries";
import type { Json } from "@/integrations/supabase/types";
import { brl, dt, errMsg, qty } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { fiadoDue } from "@/lib/credit-terms";
import { settleFiado } from "@/lib/credit-terms.functions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export function CreditPanel({ company, page, onPage, canSettle = false }: { company: string | null; page: number; onPage: (page: number) => void; canSettle?: boolean }) {
 const { data } = useSuspenseQuery(creditQuery(company, page));
 const qc = useQueryClient();
 const [selected, setSelected] = useState(""); const [note,setNote]=useState(""); const [method,setMethod]=useState("dinheiro");
 const [losses,setLosses]=useState<Map<string,{amount:number;date:string}>>(new Map());
 const [terms,setTerms]=useState<Record<string,{percent?:number}>>({});
 const [phones,setPhones]=useState<Map<string,string>>(new Map());
 const [confirmLoss,setConfirmLoss]=useState("");
 useEffect(()=>{ if(company){ supabase.from("company_business_profiles").select("feature_overrides").eq("company_id",company).maybeSingle().then(({data:profile})=>{ setLosses(creditLosses(profile?.feature_overrides)); const o=(profile?.feature_overrides??{}) as Record<string,unknown>; if(o["credit_punctuality"]&&typeof o["credit_punctuality"]==="object") setTerms(o["credit_punctuality"] as Record<string,{percent?:number}>); }); supabase.from("commercial_records").select("id, details").eq("company_id",company).eq("kind","customer").limit(1000).then(({data:rows})=>{ const map=new Map<string,string>(); for(const r of rows??[]){ const phone=(r.details as Record<string,unknown>|null)?.["phone"]; if(typeof phone==="string"&&phone) map.set(r.id,phone); } setPhones(map); }); } },[company]);
 const writeOff=useMutation({ mutationFn: async (debtId:string) => {
  const debt=data.find(d=>d.id===debtId); if(!debt||!company) throw new Error("Selecione uma dívida");
  const { data: profile, error: profileError } = await supabase.from("company_business_profiles").select("*").eq("company_id",company).maybeSingle();
  if(profileError) throw profileError;
  const overrides = profile?.feature_overrides && typeof profile.feature_overrides==="object" ? { ...(profile.feature_overrides as Record<string,unknown>) } : {};
  const raw = overrides["credit_losses"] && typeof overrides["credit_losses"]==="object" && !Array.isArray(overrides["credit_losses"]) ? { ...(overrides["credit_losses"] as Record<string,unknown>) } : {};
  const open = Math.max(0, Number(debt.principal) - Number(debt.paid_total ?? 0));
  raw[debtId] = { amount: open, date: new Date().toISOString().slice(0,10) };
  overrides["credit_losses"] = raw;
  const { error } = await supabase.from("company_business_profiles").upsert({ company_id: company, segment_id: profile?.segment_id ?? "mercadinho", custom_name: profile?.custom_name ?? null, feature_overrides: overrides as NonNullable<Json>, label_overrides: profile?.label_overrides ?? {} });
  if(error) throw error;
  return debtId;
 },onSuccess:async(debtId)=>{ setLosses(prev=>new Map(prev).set(debtId,{amount:0,date:""})); setConfirmLoss(""); await qc.invalidateQueries({queryKey:["financial-analysis"]}); toast.success("Perda por inadimplência registrada neste mês. A venda original continua no histórico."); },onError:e=>toast.error(errMsg(e)) });
 const dueOf=(d:(typeof data)[number])=>fiadoDue({principal:Number(d.principal),punctualityPercent:Number(terms[d.id]?.percent??0),dueDate:d.due_date,graceDays:Number(d.grace_days??0),lateFeePercent:Number(d.late_fee_percent??0),dailyInterestPercent:Number(d.daily_interest_percent??0)});
 const settle=useMutation({ mutationFn: async () => {
  const debt=data.find(d=>d.id===selected); if(!debt||!company) throw new Error("Selecione uma dívida");
  if(Number(terms[debt.id]?.percent??0)>0){ await settleFiado({data:{companyId:company,debtId:debt.id,method,note}}); return; }
  const r=await supabase.rpc("credit_settle",{p_debt:debt.id,p_amount:debt.amounts.total,p_method:method,p_note:note}); if(r.error) throw r.error;
 },onSuccess:async()=>{ await qc.invalidateQueries({queryKey:["credit"]});setSelected("");setNote("");toast.success("Recebimento integral registrado"); },onError:e=>toast.error(errMsg(e)) });
 return <div className="space-y-5">
  <div className="rounded-xl border bg-card p-4 text-sm">Os juros são simples, calculados sobre o saldo original após o vencimento e a tolerância. A multa é aplicada uma única vez. As condições de cada compra não mudam quando a loja altera suas configurações.</div>
  {!data.length && <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">Nenhuma compra fiada nesta página.</p>}
  {data.map(d=><article key={d.id} className="rounded-2xl border bg-card p-5 shadow-card">
   <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">{d.company} · {d.store}</h2><p className="text-sm text-muted-foreground">{company?d.customer:"Compra"} · {dt(d.created_at)} · #{d.sale_id.slice(0,8).toUpperCase()}</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs">{losses.has(d.id)?"Perda reconhecida":d.status==="pago"?"Pago":d.status==="cancelado"?"Cancelado":d.amounts.days>0?"Vencido":"Em aberto"}</span></div>
   <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"><div><p className="text-xs text-muted-foreground">Saldo original</p><b>{brl(d.principal)}</b></div><div><p className="text-xs text-muted-foreground">Juros</p><b>{brl(d.amounts.interest)}</b></div><div><p className="text-xs text-muted-foreground">Multa</p><b>{brl(d.amounts.late_fee)}</b></div><div><p className="text-xs text-muted-foreground">{d.status==="pago"?"Total pago":"Total a pagar hoje"}</p><b className="text-primary">{brl(d.status==="pago"?d.paid_total:d.status==="cancelado"?0:dueOf(d).total)}</b></div></div>
   {Number(terms[d.id]?.percent??0)>0&&d.status==="aberto"&&<p className="mt-2 text-sm">{dueOf(d).overdue?<span className="font-semibold text-destructive">Vencido há {dueOf(d).daysLate} dia(s): preço a prazo {brl(dueOf(d).termPrice)} + multa {brl(dueOf(d).lateFee)} + juros {brl(dueOf(d).interest)} = {brl(dueOf(d).total)}</span>:<span className="font-semibold text-success">Pagando até o vencimento: {brl(dueOf(d).cashValue)} (preço a prazo {brl(dueOf(d).termPrice)} com desconto de pontualidade)</span>}</p>}
   <p className="mt-3 text-sm">Vencimento: {new Date(d.due_date+"T12:00:00").toLocaleDateString("pt-BR")} · Juros: {d.daily_interest_percent}% ao dia · Multa: {d.late_fee_percent}% · Tolerância: {d.grace_days} dias</p>
   <details className="mt-4 text-sm"><summary className="cursor-pointer font-medium">Itens da compra e pagamentos</summary><ul className="mt-3 divide-y">{d.items.map((i,n)=><li key={n} className="flex justify-between gap-3 py-2"><span>{i.description} · {i.item_kind==="service"?"Serviço":"Produto"} · {qty(i.quantity)} × {brl(i.unit_price)}</span><b>{brl(i.total)}</b></li>)}</ul><p className="mt-3 text-muted-foreground">Total da compra: {brl(d.items.reduce((sum,i)=>sum+i.total,0))}. O saldo fiado é somente a parte não recebida na venda.</p></details>
   {d.status==="aberto" && !losses.has(d.id) && (company && canSettle ? <div className="mt-4">{selected===d.id?<form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();settle.mutate();}}><div><Label htmlFor="credit-method">Recebido em</Label><select id="credit-method" value={method} onChange={e=>setMethod(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3"><option value="dinheiro">Dinheiro</option><option value="pix_manual">PIX conferido manualmente</option><option value="debito_manual">Débito conferido</option><option value="credito_manual">Crédito conferido</option><option value="outros">Outros</option></select></div><div><Label htmlFor="credit-note">Comprovante / observação</Label><Input id="credit-note" minLength={3} required value={note} onChange={e=>setNote(e.target.value)}/></div><p className="text-xs text-muted-foreground sm:col-span-2">Confirme somente após conferir o recebimento integral. Este registro não movimenta dinheiro nem adiciona valor ao caixa atual.</p><Button disabled={settle.isPending}>Confirmar recebimento de {brl(dueOf(d).total)}</Button><Button type="button" variant="outline" onClick={()=>setSelected("")}>Voltar</Button></form>:<div className="flex flex-wrap gap-2">{phones.get(d.customer_id)&&<Button asChild><a href={`https://wa.me/55${phones.get(d.customer_id)!.replace(/\D/g,"")}?text=${encodeURIComponent(dueOf(d).overdue?`Olá, ${d.customer}! Sua compra no fiado venceu em ${new Date(d.due_date+"T12:00:00").toLocaleDateString("pt-BR")} e o valor atualizado é ${brl(dueOf(d).total)} (preço a prazo ${brl(dueOf(d).termPrice)} + multa ${brl(dueOf(d).lateFee)} + juros ${brl(dueOf(d).interest)}). Pode passar na loja ou falar com a gente para acertar. Obrigado!`:`Olá, ${d.customer}! Lembrando que sua compra no fiado vence em ${new Date(d.due_date+"T12:00:00").toLocaleDateString("pt-BR")}. Pagando até o vencimento você paga ${brl(dueOf(d).cashValue)}${Number(terms[d.id]?.percent??0)>0?` (preço a prazo ${brl(dueOf(d).termPrice)} com desconto de pontualidade)`:""}. Obrigado pela preferência!`)}`} target="_blank" rel="noreferrer">Cobrar pelo WhatsApp</a></Button>}<Button variant="outline" onClick={()=>setSelected(d.id)}>Registrar recebimento integral</Button>{confirmLoss===d.id?<><Button variant="destructive" disabled={writeOff.isPending} onClick={()=>writeOff.mutate(d.id)}>Confirmar baixa como perda de {brl(Math.max(0,Number(d.principal)-Number(d.paid_total??0)))}</Button><Button type="button" variant="ghost" onClick={()=>setConfirmLoss("")}>Voltar</Button></>:<Button type="button" variant="ghost" className="text-destructive" onClick={()=>setConfirmLoss(d.id)}>Baixar como perda (incobrável)</Button>}</div>}</div>:!company?<div className="mt-4 rounded-lg bg-muted p-4"><Button disabled>Pagar por PIX</Button><p className="mt-2 text-xs text-muted-foreground">O pagamento PIX pelo painel estará disponível quando este estabelecimento conectar uma instituição com integração ativa. Não envie comprovantes como confirmação automática.</p></div>:null)}
  </article>)}
  <div className="flex justify-between gap-3"><Button variant="outline" disabled={page===0} onClick={()=>onPage(page-1)}>Página anterior</Button><span className="self-center text-sm">Página {page+1}</span><Button variant="outline" disabled={data.length<50} onClick={()=>onPage(page+1)}>Próxima página</Button></div>
 </div>;
}
