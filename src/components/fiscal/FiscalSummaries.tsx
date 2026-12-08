import { Fragment, useEffect, useRef, useState } from 'react';
import { SupplierName } from './SupplierName';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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

export function FiscalSummaries({companyId,environment,owner,from,to}:{companyId:string;environment:'teste'|'producao';owner:boolean;from?:string|undefined;to?:string|undefined}) {
  const call=useServerFn(fiscalConnector),qc=useQueryClient();
    const [detail,setDetail]=useState<FiscalSummary|null>(null);
  const key=['fiscal_summaries',companyId,environment];
  const summaries=useInfiniteQuery({queryKey:key,initialPageParam:'0',queryFn:({pageParam})=>call({data:{companyId,environment,action:'summaries',cursor:pageParam}}),getNextPageParam:page=>page.nextCursor,retry:false});
  const mutation=useMutation({mutationFn:call});
  const attempted=useRef(new Set<string>());
  const [sending,setSending]=useState<string|null>(null);
  useEffect(()=>{if(summaries.hasNextPage&&!summaries.isFetching&&!summaries.isError)void summaries.fetchNextPage();},[summaries.hasNextPage,summaries.isFetching,summaries.isError,summaries.fetchNextPage]);
  const all=summaries.data?.pages.flatMap(page=>page.summaryRows??[])??[];
  const rows=all.filter(row=>inInvoicePeriod(row.issuedAt,from,to));
  // Ciência automática (escolha do proprietário): envia uma vez por nota autorizada sem evento, em sequência.
  const ready=owner&&!summaries.isPending&&!summaries.hasNextPage&&!summaries.isError;
  const queue=ready?all.filter(r=>r.invoiceStatus==='1'&&!r.science&&!attempted.current.has(r.accessKey)):[];
  const queueKey=queue.map(r=>r.accessKey).join(',');
  useEffect(()=>{
    if(!queueKey||sending)return;
    let cancelled=false;
    void (async()=>{
      let ok=0,fail=0;
      for(const k of queueKey.split(',')){
        if(cancelled)break;
        attempted.current.add(k);setSending(k);
        try{const r=await mutation.mutateAsync({data:{companyId,environment,action:'science',accessKey:k,approved:true}});if(r.manifestation&&['accepted','unlinked'].includes(r.manifestation.state))ok++;else fail++;}catch{fail++;}
      }
      setSending(null);
      await Promise.all([qc.invalidateQueries({queryKey:key}),qc.invalidateQueries({queryKey:['fiscal_connector',companyId,environment]})]);
      if(ok)toast.success(`Ciência enviada automaticamente para ${ok} nota(s). O XML completo chega na próxima busca na SEFAZ.`);
      if(fail)toast.error(`${fail} nota(s) não tiveram a ciência confirmada. Veja a situação na tabela.`);
    })();
    return()=>{cancelled=true;};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[queueKey]);
  const status=(row:FiscalSummary)=>{
    if(row.invoiceStatus==='3')return {label:'Cancelada pelo emitente',cls:'bg-destructive/15 text-destructive'};
    if(row.invoiceStatus==='2')return {label:'Denegada',cls:'bg-destructive/15 text-destructive'};
    if(sending===row.accessKey||row.science?.state==='sending')return {label:'Enviando ciência…',cls:'bg-primary/15 text-primary'};
    if(row.science&&['accepted','unlinked'].includes(row.science.state))return {label:'Aguardando XML',cls:'bg-success/15 text-success'};
    if(row.science)return {label:'Ciência com problema',cls:'bg-warning/25 text-warning-foreground'};
    return {label:owner?'Na fila automática':'Aguardando proprietário',cls:'bg-muted text-muted-foreground'};
  };
  if(!summaries.isPending&&(summaries.isError||all.length===0))return null;
  return <section className="mb-6 space-y-3" aria-label="Resumos aguardando XML">
    <div><h3 className="font-semibold">Notas recebidas da SEFAZ aguardando XML</h3><p className="text-sm text-muted-foreground">A ciência é enviada automaticamente para liberar o XML completo. Ela não confirma compra nem recebimento e não altera o estoque. Se houver algo errado, use <strong>Problema com a nota</strong>.</p></div>
    <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-success/15 px-2 py-0.5 text-success">Verde: ciência feita, aguardando XML</span><span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">Azul: enviando</span><span className="rounded-full bg-warning/25 px-2 py-0.5 text-warning-foreground">Amarelo: precisa de atenção</span><span className="rounded-full bg-destructive/15 px-2 py-0.5 text-destructive">Vermelho: cancelada ou denegada</span></div>
    <p className="text-sm text-muted-foreground">{rows.length} nota(s) no período · {all.length} carregada(s){summaries.isFetching ? " · Carregando histórico…" : ""}.</p>
    {summaries.isPending?<p role="status">Carregando notas…</p>:summaries.error?<div role="alert"><p className="text-sm text-destructive">{errMsg(summaries.error)}</p><Button variant="outline" onClick={()=>{void summaries.refetch();}}>Tentar carregar novamente</Button></div>:rows.length===0?<p className="text-sm text-muted-foreground">Nenhuma nota aguardando XML neste período.</p>:
    <div className="overflow-x-auto rounded-lg border border-border"><Table>
      <TableHeader><TableRow><TableHead>Fornecedor</TableHead><TableHead>Emissão</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Situação</TableHead><TableHead>Ações</TableHead></TableRow></TableHeader>
      <TableBody>{[...rows].sort((a,b)=>(b.issuedAt||'').localeCompare(a.issuedAt||'')).map((row,i,list)=>{const st=status(row);const m=(row.issuedAt||'').slice(0,7);const head=i===0||(list[i-1]!.issuedAt||'').slice(0,7)!==m;return <Fragment key={row.accessKey}>{head&&<TableRow className="bg-muted/60 hover:bg-muted/60"><TableCell colSpan={5} className="py-1.5 text-sm font-semibold capitalize">{m?new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):'Sem data de emissão'}</TableCell></TableRow>}<TableRow aria-label={`NF-e ${row.accessKey}`}>
        <TableCell className="min-w-[220px]"><SupplierName document={row.issuerCnpj||''} legalName={row.issuer||''} /></TableCell>
        <TableCell className="whitespace-nowrap">{invoiceDate(row.issuedAt)}</TableCell>
        <TableCell className="tabular whitespace-nowrap text-right">{Number.isFinite(Number(row.amount))&&row.amount?brl(Number(row.amount)):'—'}</TableCell>
        <TableCell><span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${st.cls}`} title={row.science?scienceMessage(row.science):undefined}>{st.label}</span></TableCell>
        <TableCell><div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" onClick={()=>setDetail(row)}>Ver detalhes</Button><FiscalProblemActions companyId={companyId} environment={environment} accessKey={row.accessKey} issuer={row.issuer} amount={Number(row.amount)} owner={owner} /></div></TableCell>
      </TableRow></Fragment>;})}</TableBody>
    </Table></div>}
    {summaries.hasNextPage&&<Button variant="outline" disabled={summaries.isFetchingNextPage} onClick={()=>{void summaries.fetchNextPage();}}>{summaries.isFetchingNextPage?'Carregando…':'Carregar mais resumos'}</Button>}
    <Dialog open={detail!==null} onOpenChange={open=>{if(!open)setDetail(null);}}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Detalhes do resumo da NF-e</DialogTitle><DialogDescription>Informações disponíveis antes da liberação do XML completo.</DialogDescription></DialogHeader>{detail&&<div className="space-y-3 text-sm"><div>Nome fantasia: <span className="font-medium"><InvoiceTradeName document={detail.issuerCnpj || ''} /></span></div><p>Razão social: <span className="font-medium">{detail.issuer||'Não informada no resumo'}</span></p><p>CNPJ / CPF: {detail.issuerCnpj||'—'}</p><p>Data de emissão: {invoiceDate(detail.issuedAt)}</p><p>Valor: {brl(Number(detail.amount))}</p><p className="break-all">Chave: {detail.accessKey}</p><FiscalProblemActions companyId={companyId} environment={environment} accessKey={detail.accessKey} issuer={detail.issuer} amount={Number(detail.amount)} owner={owner} /><p>Situação no resumo: {detail.invoiceStatus==='1'?'Autorizada':detail.invoiceStatus==='2'?'Denegada':detail.invoiceStatus==='3'?'Cancelada':detail.invoiceStatus||'Não informada'}</p>{detail.science&&<p>{scienceMessage(detail.science)}</p>}<div className="rounded-md bg-muted p-3"><h3 className="font-semibold">Produtos e XML completo</h3><p>O resumo não contém produtos nem o XML completo. A ciência é enviada automaticamente; aguarde a liberação e busque novamente. Quando a nota for recebida, abra Ver detalhes na lista de notas abaixo para ler os produtos e o arquivo inteiro.</p></div></div>}</DialogContent></Dialog>
  </section>;
}