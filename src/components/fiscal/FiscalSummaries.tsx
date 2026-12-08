import { useEffect, useState } from 'react';
import { FiscalProblemActions } from './FiscalProblemActions';
import { InvoiceTradeName } from './InvoiceTradeName';
import { useServerFn } from '@tanstack/react-start';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fiscalConnector } from '@/lib/fiscal-connector.functions';
import { scienceMessage, type FiscalSummary } from '@/lib/fiscal-connector';
import { invoiceDate, inInvoicePeriod } from '@/lib/invoice-view';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { errMsg, brl } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';

export function FiscalSummaries({companyId,environment,owner,from,to}:{companyId:string;environment:'teste'|'producao';owner:boolean;from?:string|undefined;to?:string|undefined}) {
  const call=useServerFn(fiscalConnector),qc=useQueryClient();
  const [selected,setSelected]=useState<FiscalSummary|null>(null);
  const [detail,setDetail]=useState<FiscalSummary|null>(null);
  const key=['fiscal_summaries',companyId,environment];
  const summaries=useInfiniteQuery({queryKey:key,initialPageParam:'0',queryFn:({pageParam})=>call({data:{companyId,environment,action:'summaries',cursor:pageParam}}),getNextPageParam:page=>page.nextCursor,retry:false});
  const mutation=useMutation({mutationFn:call,onSuccess:async result=>{
    setSelected(null);
    await Promise.all([qc.invalidateQueries({queryKey:key}),qc.invalidateQueries({queryKey:['fiscal_connector',companyId,environment]})]);
    if(result.manifestation) {
      const message=scienceMessage(result.manifestation);
      if(['accepted','unlinked'].includes(result.manifestation.state))toast.success(message);else toast.error(message);
    }else toast.error('Não foi possível confirmar o registro da ciência. Verifique a nota antes de tentar novamente.');
  },onError:error=>toast.error(errMsg(error))});
  useEffect(()=>{if(summaries.hasNextPage&&!summaries.isFetching&&!summaries.isError)void summaries.fetchNextPage();},[summaries.hasNextPage,summaries.isFetching,summaries.isError,summaries.fetchNextPage]);
  const all=summaries.data?.pages.flatMap(page=>page.summaryRows??[])??[];
  const rows=all.filter(row=>inInvoicePeriod(row.issuedAt,from,to));
  return <section className="space-y-3 border-t border-border pt-4" aria-label="Resumos aguardando XML">
    <div><h3 className="font-semibold">Resumos aguardando XML</h3><p className="text-sm text-muted-foreground">A ciência só é enviada depois da sua aprovação individual. Ela não confirma compra nem recebimento e não altera o estoque. Uma manifestação conclusiva continua sendo necessária conforme as regras fiscais.</p></div>
    <p className="text-sm text-muted-foreground">{rows.length} resumo(s) no período · {all.length} carregado(s){summaries.isFetching ? " · Carregando histórico…" : ""}. Usa o mesmo período da lista de notas abaixo.</p>
    {summaries.isPending?<p role="status">Carregando resumos…</p>:summaries.error?<div role="alert"><p className="text-sm text-destructive">{errMsg(summaries.error)}</p><Button variant="outline" onClick={()=>{void summaries.refetch();}}>Tentar carregar novamente</Button></div>:rows.length===0?<p className="text-sm text-muted-foreground">Nenhum resumo aguardando XML neste período.</p>:rows.map(row=><article key={row.accessKey} aria-label={`Resumo da NF-e ${row.accessKey}`} className="space-y-2 rounded-lg border border-border p-3">
      <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"><div className="min-w-0"><p className="font-medium break-words">{row.issuer||'Emitente não informado'}</p><p className="text-sm text-muted-foreground">Documento do emitente: {row.issuerCnpj||'—'}</p></div><p className="text-sm font-medium">{Number.isFinite(Number(row.amount))&&row.amount?brl(Number(row.amount)):'Valor não informado'}</p></div>
      <p className="text-xs text-muted-foreground">Emissão: {invoiceDate(row.issuedAt)}</p>
      <p className="break-all text-xs">Chave: {row.accessKey}</p>
      {row.science&&<div role="status" className={`text-sm ${['accepted','unlinked'].includes(row.science.state)?'text-success':'text-muted-foreground'}`}><p>{scienceMessage(row.science)}</p>{row.science.protocol&&<p>Protocolo: {row.science.protocol}</p>}</div>}
      <Button variant="outline" onClick={()=>setDetail(row)}>Ver detalhes</Button><FiscalProblemActions companyId={companyId} environment={environment} accessKey={row.accessKey} issuer={row.issuer} amount={Number(row.amount)} owner={owner} />
      {row.invoiceStatus!=='1'?<p className="text-sm text-muted-foreground">Esta nota não está autorizada no resumo; não é possível enviar ciência por aqui.</p>:owner&&!['accepted','unlinked'].includes(row.science?.state??'')?<Button variant="outline" disabled={mutation.isPending} onClick={()=>setSelected(row)}>{row.science?'Revisar e autorizar nova tentativa':'Revisar e autorizar ciência'}</Button>:!owner?<p className="text-xs text-muted-foreground">A aprovação de ciência é exclusiva do proprietário.</p>:null}
    </article>)}
    {summaries.hasNextPage&&<Button variant="outline" disabled={summaries.isFetchingNextPage} onClick={()=>{void summaries.fetchNextPage();}}>{summaries.isFetchingNextPage?'Carregando…':'Carregar mais resumos'}</Button>}
    <Dialog open={detail!==null} onOpenChange={open=>{if(!open)setDetail(null);}}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Detalhes do resumo da NF-e</DialogTitle><DialogDescription>Informações disponíveis antes da liberação do XML completo.</DialogDescription></DialogHeader>{detail&&<div className="space-y-3 text-sm"><p>Razão social: <span className="font-medium">{detail.issuer||'Não informada no resumo'}</span></p><div>Nome fantasia: <InvoiceTradeName document={detail.issuerCnpj || ''} /></div><p>CNPJ / CPF: {detail.issuerCnpj||'—'}</p><p>Data de emissão: {invoiceDate(detail.issuedAt)}</p><p>Valor: {brl(Number(detail.amount))}</p><p className="break-all">Chave: {detail.accessKey}</p><FiscalProblemActions companyId={companyId} environment={environment} accessKey={detail.accessKey} issuer={detail.issuer} amount={Number(detail.amount)} owner={owner} /><p>Situação no resumo: {detail.invoiceStatus==='1'?'Autorizada':detail.invoiceStatus==='2'?'Denegada':detail.invoiceStatus==='3'?'Cancelada':detail.invoiceStatus||'Não informada'}</p>{detail.science&&<p>{scienceMessage(detail.science)}</p>}<div className="rounded-md bg-muted p-3"><h3 className="font-semibold">Produtos e XML completo</h3><p>O resumo não contém produtos nem o XML completo. Após sua aprovação individual da ciência, aguarde a liberação e busque novamente. Quando a nota for recebida, abra Ver detalhes na lista de notas abaixo para ler os produtos e o arquivo inteiro.</p></div></div>}</DialogContent></Dialog>
    <AlertDialog open={selected!==null} onOpenChange={open=>{if(!open&&!mutation.isPending)setSelected(null);}}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Autorizar ciência desta nota?</AlertDialogTitle><AlertDialogDescription>Você autoriza informar à SEFAZ que conhece a existência desta NF-e. Isso não confirma a compra nem o recebimento dos produtos. O envio tem efeito fiscal e não garante liberação imediata do XML.</AlertDialogDescription></AlertDialogHeader>
        {selected&&<div className="min-w-0 space-y-2 text-sm"><p className="font-medium">{selected.issuer||'Emitente não informado'}</p><p>Documento do emitente: {selected.issuerCnpj||'—'}</p><p>Valor: {selected.amount&&Number.isFinite(Number(selected.amount))?brl(Number(selected.amount)):'—'}</p><p className="break-all">Chave: {selected.accessKey}</p><p>Ambiente: {environment==='producao'?'Produção — com efeito fiscal':'Homologação — testes sem validade fiscal'}</p></div>}
        <AlertDialogFooter><AlertDialogCancel disabled={mutation.isPending}>Não autorizar</AlertDialogCancel><AlertDialogAction disabled={mutation.isPending||!selected} onClick={event=>{event.preventDefault();if(selected)mutation.mutate({data:{companyId,environment,action:'science',accessKey:selected.accessKey,approved:true}});}}>{mutation.isPending?'Enviando ciência…':'Autorizar e enviar ciência'}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}