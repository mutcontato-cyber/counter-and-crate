import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fiscalConnector } from '@/lib/fiscal-connector.functions';
import { recipientEventLabel, recipientEventMessage } from '@/lib/fiscal-connector';
import { readInvoiceXml } from '@/lib/invoice-view';
import { invoiceProblemEvent } from '@/lib/invoice-problem';
import { supabase } from '@/integrations/supabase/client';
import { brl, dt, errMsg } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Props = { companyId: string; environment: 'teste'|'producao'; accessKey: string; issuer: string; amount: number; owner: boolean; invoiceId?: string };
const OPTIONS = [
  ['unknown', 'Não reconheço essa compra'],
  ['refused', 'Recusei toda a mercadoria / compra não realizada'],
  ['wrong', 'Vieram produtos errados'],
  ['missing', 'Faltaram produtos'],
  ['damaged', 'Produtos danificados'],
] as const;

export function FiscalProblemActions(props: Props) {
  const [open,setOpen]=useState(false);
  return <>
    <Button variant="outline" onClick={()=>setOpen(true)}>Problema com a nota / recusa</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Problema com a nota / recusa</DialogTitle><DialogDescription>Escolha o que realmente aconteceu. Manifestação do destinatário não cancela a NF-e do fornecedor.</DialogDescription></DialogHeader>
      {open&&<ProblemReview key={`${props.companyId}-${props.environment}-${props.accessKey}`} {...props} close={()=>setOpen(false)} />}
    </DialogContent></Dialog>
  </>;
}

function ProblemReview({close,...props}:Props & {close:()=>void}) {
  const call=useServerFn(fiscalConnector),qc=useQueryClient();
  const [choice,setChoice]=useState(''),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[review,setReview]=useState(false);
  const historyKey=['fiscal_events',props.companyId,props.environment,props.accessKey];
  const status=useQuery({queryKey:historyKey,queryFn:()=>call({data:{companyId:props.companyId,environment:props.environment,accessKey:props.accessKey,action:'event_history'}}),retry:false});
  const eventType=invoiceProblemEvent(choice);
  const blocked=(status.data?.eventHistory??[]).some(event=>event.state!=='rejected');
  const send=useMutation({mutationFn:call,onSuccess:async result=>{
    setReview(false);setConfirmed(false);
    await Promise.all([qc.invalidateQueries({queryKey:historyKey}),qc.invalidateQueries({queryKey:['fiscal_summaries',props.companyId,props.environment]})]);
    if(result.recipientEvent){const message=recipientEventMessage(result.recipientEvent);if(result.recipientEvent.state==='accepted')toast.success(message);else toast.error(message);}else toast.error('Não foi possível confirmar o evento. Consulte o histórico antes de tentar novamente.');
  },onError:error=>toast.error(errMsg(error))});
  const occurrence=useMutation({mutationFn:async()=>{
    if(!props.invoiceId)throw new Error('Abra a nota com o XML completo para registrar a ocorrência dos produtos.');
    const title=OPTIONS.find(([value])=>value===choice)?.[1]??'Problema com a nota';
    const {error}=await supabase.rpc('log_invoice_occurrence',{p_invoice:props.invoiceId,p_note:`${title}: ${reason.trim()}`});if(error)throw error;
  },onSuccess:async()=>{await qc.invalidateQueries({queryKey:['incoming_invoice_events',props.invoiceId]});toast.success('Ocorrência registrada no histórico da nota. Nenhum evento foi enviado à SEFAZ.');close();},onError:error=>toast.error(errMsg(error))});
  const busy=send.isPending||occurrence.isPending;
  return <div className="space-y-4 text-sm">
    <div className="space-y-1 rounded-md bg-muted p-3"><p className="font-medium break-words">{props.issuer}</p><p>Valor: {brl(props.amount)}</p><p className="break-all">Chave: {props.accessKey}</p><p>Ambiente: {props.environment==='producao'?'Produção — com efeito fiscal':'Homologação — sem validade fiscal'}</p></div>
    <p className="rounded-md border border-border p-3">Não é possível garantir ausência de multas. Prazos e obrigações dependem da operação e das regras fiscais; confirme com seu contador. Só o emitente pode solicitar o cancelamento fiscal da nota.</p>
    <div className="space-y-2"><Label htmlFor="invoice-problem">O que aconteceu?</Label><Select value={choice} disabled={busy||review} onValueChange={value=>{setChoice(value);setReason('');setConfirmed(false);}}><SelectTrigger id="invoice-problem"><SelectValue placeholder="Selecione o problema" /></SelectTrigger><SelectContent>{OPTIONS.map(([value,label])=><SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
    {choice==='unknown'&&<p>Será enviado <strong>Desconhecimento da Operação (210220)</strong>: você declara que não reconhece a compra. Não use esta opção para falta, avaria ou produtos errados de uma compra conhecida.</p>}
    {choice==='refused'&&<p>Será enviada <strong>Operação não Realizada (210240)</strong>: você declara que a compra não aconteceu ou que recusou toda a mercadoria. Não use para uma entrega recebida parcialmente.</p>}
    {choice&&!eventType&&<p>Será registrada uma <strong>ocorrência interna</strong>, sem evento à SEFAZ. Informe produtos, quantidades e danos; combine com o fornecedor e o contador a devolução, correção ou abatimento. Se recusou toda a entrega, escolha a opção de recusa total.</p>}
    {choice&&choice!=='unknown'&&<div className="space-y-2"><Label htmlFor="invoice-problem-reason">{eventType?'Justificativa da recusa total':'Detalhes da ocorrência'}</Label><Textarea id="invoice-problem-reason" value={reason} disabled={busy||review} maxLength={eventType?255:1800} onChange={e=>setReason(e.target.value)} placeholder="Descreva o que aconteceu, com produtos e quantidades quando necessário." /><p className="text-xs text-muted-foreground">{eventType?`${reason.trim().length}/255 caracteres · mínimo de 15`:'Descreva os produtos e o que veio errado, faltando ou danificado.'}</p></div>}
    {eventType&&<>
      {!props.owner&&<p role="alert">Somente o proprietário pode aprovar e enviar esta declaração à SEFAZ.</p>}
      {status.isPending&&<p role="status">Verificando a nota e o histórico fiscal…</p>}
      {status.error&&<div role="alert"><p>{errMsg(status.error)}</p><Button variant="outline" onClick={()=>{void status.refetch();}}>Verificar novamente</Button></div>}
      {status.data?.eventEligible===false&&<p role="alert">O conector não encontrou uma nota autorizada para este destinatário e ambiente. Sincronize as notas da SEFAZ e confira a situação fiscal antes de enviar.</p>}
      {blocked&&<p role="alert">Já existe uma declaração registrada, duplicada ou com resultado incerto. Não será reenviada nem substituída por aqui. Confira o histórico com seu contador antes de qualquer retificação.</p>}
      {!review?<Button disabled={!props.owner||busy||status.data?.eventEligible!==true||blocked||(eventType==='210240'&&reason.trim().length<15)} onClick={()=>setReview(true)}>Revisar declaração antes de enviar</Button>:<div className="space-y-3 rounded-md border border-destructive/40 p-3" aria-label="Revisão da declaração fiscal">
        <h3 className="font-semibold">Revisão: {recipientEventLabel(eventType)}</h3>{eventType==='210240'&&<p className="whitespace-pre-wrap break-words">Justificativa: {reason.trim()}</p>}
        <label className="flex items-start gap-2"><Checkbox checked={confirmed} disabled={busy} onCheckedChange={value=>setConfirmed(value===true)} /><span>Confirmo que esta declaração corresponde ao que aconteceu e autorizo o envio desta nota à SEFAZ. Entendo que não cancela a NF-e do fornecedor nem garante isenção de multas.</span></label>
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>{setReview(false);setConfirmed(false);}}>Voltar sem enviar</Button><Button disabled={!confirmed||busy||!props.owner||blocked||status.data?.eventEligible!==true} onClick={()=>send.mutate({data:{companyId:props.companyId,environment:props.environment,accessKey:props.accessKey,action:'recipient_event',eventType,justification:eventType==='210240'?reason.trim():'',approved:true}})}>{send.isPending?'Enviando declaração…':'Autorizar e enviar à SEFAZ'}</Button></div>
      </div>}
    </>}
    {choice&&!eventType&&(props.invoiceId?<Button disabled={busy||reason.trim().length<3} onClick={()=>occurrence.mutate()}>{occurrence.isPending?'Registrando…':'Registrar ocorrência — sem envio à SEFAZ'}</Button>:<p>Este resumo não contém os produtos. Para registrar a ocorrência no histórico, abra a nota com o XML completo após sua liberação. Nenhuma declaração fiscal será enviada por esta opção.</p>)}
    <section aria-label="Histórico das declarações fiscais" className="space-y-2 border-t border-border pt-3"><h3 className="font-semibold">Histórico das declarações fiscais</h3>{status.data?.eventHistory?.length?status.data.eventHistory.map((event,index)=><article key={index} className="space-y-1 rounded-md bg-muted p-3"><p className="font-medium">{recipientEventLabel(event.eventType)} · {event.eventType}</p><p>{recipientEventMessage(event)}</p>{event.approvedAt&&<p>Aprovação: {dt(new Date(event.approvedAt).toISOString())}</p>}{event.code&&<p>Código da SEFAZ: {event.code}</p>}{event.protocol&&<p>Protocolo: {event.protocol}</p>}{event.justification&&<p className="whitespace-pre-wrap break-words">Justificativa: {event.justification}</p>}</article>):<p className="text-muted-foreground">{status.isPending?'Carregando histórico…':status.error?'Histórico indisponível. Nenhum envio será permitido sem verificação.':'Nenhuma declaração conclusiva registrada pelo conector para esta nota.'}</p>}</section>
    <Button variant="outline" disabled={busy} onClick={close}>Fechar sem novo envio</Button>
  </div>;
}

export function InvoiceProblemActions({xml,...props}:Omit<Props,'environment'> & {xml:string}) {
  const [environment,setEnvironment]=useState<'teste'|'producao'|null>(null);
  useEffect(()=>{setEnvironment(null);try{const parsed=readInvoiceXml(xml);const value=parsed.fields.find(field=>/\/ide\[\d+\]\/tpAmb\[\d+\]$/.test(field.path))?.value;if(value==='1'||value==='2')setEnvironment(value==='1'?'producao':'teste');}catch{/* The XML viewer displays parsing errors. */}},[xml]);
  return environment?<FiscalProblemActions key={`${props.companyId}-${environment}-${props.accessKey}`} {...props} environment={environment} />:<p className="text-xs text-muted-foreground">As ações fiscais exigem um XML válido com o ambiente de emissão identificado.</p>;
}