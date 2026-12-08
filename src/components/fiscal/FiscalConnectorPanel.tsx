import { useState } from 'react';
import { CheckCircle2, Upload } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fiscalConnector, type FiscalConnectorInput } from '@/lib/fiscal-connector.functions';
import { collectAvailableInvoices } from '@/lib/fiscal-collection';
import { FISCAL_UFS, nfceMessage } from '@/lib/fiscal-connector';
import { errMsg } from '@/lib/format';
import { Panel } from '@/components/app/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from '@/components/ui/select';
export function FiscalConnectorPanel({companyId,storeId,owner}:{companyId:string;storeId:string;owner:boolean;from?:string|undefined;to?:string|undefined}){
  const call=useServerFn(fiscalConnector),qc=useQueryClient();
  const [environment,setEnvironment]=useState<'teste'|'producao'>('producao'),[uf,setUf]=useState(''),[password,setPassword]=useState(''),[file,setFile]=useState<File|null>(null),[form,setForm]=useState(false),[cscId,setCscId]=useState(''),[csc,setCsc]=useState(''),[cscForm,setCscForm]=useState(false);
    const key=['fiscal_connector',companyId,environment];
  const status=useQuery({queryKey:key,queryFn:()=>call({data:{companyId,environment,action:'status'}}),retry:false});
  const mutation=useMutation({mutationFn:async (input: { data: FiscalConnectorInput }) => {
    if(input.data.action==='query'||input.data.action==='pending')return collectAvailableInvoices(action=>call({data:{...input.data,action}}),input.data.action);
    return call(input);
  },onSuccess:async(result)=>{
    setPassword('');setFile(null);setForm(false);setCsc('');setCscId('');setCscForm(false);
    await Promise.all([qc.invalidateQueries({queryKey:key}),qc.invalidateQueries({queryKey:['incoming_invoices',companyId]}),qc.invalidateQueries({queryKey:['fiscal_summaries',companyId,environment]})]);
    if(result.nfce){(result.nfce.state==='authorized'?toast.success:toast.error)(nfceMessage(result.nfce));return;}
    if(result.errors?.length)toast.error(result.errors.join('. '));
    else if(result.imported)toast.success(`${result.imported} nota(s) recebida(s) da SEFAZ`);
    else toast.success(result.nextAt && result.nextAt>Date.now()?'Consulta registrada. Aguarde o próximo horário permitido pela SEFAZ':'Operação fiscal concluída');
  },onError:(e)=>toast.error(errMsg(e))});
  async function save(){
    if(!file||!uf){toast.error('Escolha o A1 e o estado da empresa');return;}
    if(file.size>65536){toast.error('O arquivo A1 deve ter até 64 KB');return;}
    const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
    mutation.mutate({data:{companyId,environment,action:'certificate',pfx:btoa(binary),password,uf}});
  }
  const configured=status.data?.configured,registered=status.data?.registered;
  return <Panel className="mb-5 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Conexão direta com a SEFAZ</h2><p className="text-sm text-muted-foreground">Certificado A1 por empresa, sem envio manual de cada XML.</p></div>
      <Select value={environment} onValueChange={(v)=>setEnvironment(v as 'teste'|'producao')}><SelectTrigger className="w-48" aria-label="Ambiente fiscal"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="producao">Produção</SelectItem><SelectItem value="teste">Homologação (testes)</SelectItem></SelectContent></Select></div>
    {status.isPending?<p className="text-sm">Verificando a conexão…</p>:status.error?<p className="text-sm text-destructive">{errMsg(status.error)}</p>:!configured?<p className="text-sm text-muted-foreground">O conector fiscal ainda não foi instalado. A hospedagem segura precisa ser configurada antes de enviar seu certificado.</p>:<>
      <p className="text-sm">{registered?`A1 cadastrado — validade: ${status.data?.validUntil?new Date(status.data.validUntil).toLocaleDateString('pt-BR'):'—'}`:'Nenhum certificado cadastrado para este ambiente.'}</p>
      {!!status.data?.nextAt && status.data.nextAt>Date.now() && <p className="text-sm">Próxima consulta permitida: {new Date(status.data.nextAt).toLocaleString('pt-BR')}.</p>}
      {!!status.data?.summaries && <p className="text-sm">{status.data.summaries} nota(s) aguardando XML — aparecem na lista de notas abaixo.</p>}
      <div className="flex flex-wrap gap-2">{owner&&<Button variant="outline" disabled={mutation.isPending} onClick={()=>setForm(!form)}>{registered?'Substituir A1':'Cadastrar A1'}</Button>}
        {registered&&<><Button disabled={mutation.isPending||!storeId} onClick={()=>mutation.mutate({data:{companyId,environment,storeId,action:'query'}})}>{mutation.isPending?'Recebendo notas…':'Buscar notas na SEFAZ'}</Button>
        {!!status.data?.pending&&<Button variant="outline" disabled={mutation.isPending||!storeId} onClick={()=>mutation.mutate({data:{companyId,environment,storeId,action:'pending'}})}>Receber notas pendentes ({status.data.pending})</Button>}
        {owner&&<Button variant="outline" disabled={mutation.isPending} onClick={()=>{if(confirm('Remover o A1 e os documentos guardados neste conector? As notas já importadas no MutPDV serão mantidas.'))mutation.mutate({data:{companyId,environment,action:'delete'}});}}>Remover A1</Button>}</>}
      </div>
      {registered&&<div className="rounded-md border p-3 space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="text-sm font-medium">CSC da NFC-e (cupom do caixa)</p><p className={status.data?.cscId?'text-sm text-emerald-700':'text-sm text-muted-foreground'}>{status.data?.cscId?`Cadastrado — ID ${status.data.cscId}. O código fica guardado com segurança e não é exibido.`:'Ainda não cadastrado. Sem ele não é possível emitir NFC-e neste ambiente.'}</p></div>{owner&&<Button variant="outline" size="sm" disabled={mutation.isPending} onClick={()=>setCscForm(!cscForm)}>{status.data?.cscId?'Substituir CSC':'Cadastrar CSC'}</Button>}</div>
        {owner&&environment==='teste'&&status.data?.cscId&&<div className="flex flex-wrap items-center gap-2"><Button size="sm" disabled={mutation.isPending} onClick={()=>mutation.mutate({data:{companyId,environment,action:'nfce_test',testId:crypto.randomUUID()}})}>{mutation.isPending?'Emitindo…':'Emitir NFC-e de teste (R$ 1,00)'}</Button><span className="text-xs text-muted-foreground">Sem valor fiscal. Necessária uma vez antes de emitir em produção.</span></div>}
        {cscForm&&owner&&<div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-end"><div className="space-y-1"><Label htmlFor="csc-id">ID do CSC</Label><Input id="csc-id" inputMode="numeric" autoComplete="off" value={cscId} onChange={e=>setCscId(e.target.value.replace(/\D/g,'').slice(0,6))}/></div><div className="space-y-1"><Label htmlFor="csc-code">Código CSC</Label><Input id="csc-code" type="password" autoComplete="off" value={csc} onChange={e=>setCsc(e.target.value.replace(/[^A-Za-z0-9]/g,'').slice(0,36))}/></div><Button disabled={mutation.isPending||!cscId||csc.length<16} onClick={()=>mutation.mutate({data:{companyId,environment,action:'csc',cscId,csc}})}>Salvar CSC com segurança</Button><p className="text-xs text-muted-foreground sm:col-span-3">Gere o CSC no site da SEFAZ-GO para o ambiente escolhido acima (homologação ou produção). Cada ambiente tem o seu.</p></div>}
      </div>}
      {registered&&!storeId&&<p className="text-sm text-muted-foreground">Escolha a loja acima para receber as notas.</p>}
      {form&&owner&&<div className="grid gap-3 border-t pt-3 sm:grid-cols-3"><div className="min-w-0 space-y-2">
        <Label htmlFor="fiscal-pfx">Arquivo A1 (.pfx ou .p12)</Label>
        <div className={`relative rounded-md border focus-within:ring-2 focus-within:ring-ring ${file?'border-success bg-success/10 text-success':'border-input bg-transparent text-foreground'}`}>
          <input id="fiscal-pfx" type="file" accept=".pfx,.p12" aria-describedby="fiscal-file-status" className="peer sr-only" disabled={mutation.isPending} onChange={e=>setFile(e.target.files?.[0]??null)}/>
          <label htmlFor="fiscal-pfx" className="flex min-h-10 cursor-pointer items-center gap-2 px-3 py-2 text-sm font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-50">
            {file?<CheckCircle2 className="size-4 shrink-0" aria-hidden="true"/>:<Upload className="size-4 shrink-0" aria-hidden="true"/>}
            {file?'Arquivo selecionado — trocar':'Escolher arquivo A1'}
          </label>
        </div>
        <div id="fiscal-file-status" role="status" aria-live="polite" className={file?'space-y-1 text-sm text-success':'text-xs text-muted-foreground'}>
          {file?<><p className="font-medium">Arquivo A1 selecionado</p><p className="break-all">{file.name}</p><p className="text-xs">O certificado será validado ao salvar.</p></>:<p>Nenhum arquivo selecionado.</p>}
        </div>
      </div><div className="space-y-1"><Label htmlFor="fiscal-password">Senha do certificado</Label><Input id="fiscal-password" type="password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)}/></div><div className="space-y-1"><Label>Estado da empresa</Label><Select value={uf} onValueChange={setUf}><SelectTrigger aria-label="Estado da empresa"><SelectValue placeholder="Escolha o estado"/></SelectTrigger><SelectContent>{FISCAL_UFS.map(([code,name])=><SelectItem key={code} value={code}>{name}</SelectItem>)}</SelectContent></Select></div><p className="text-xs text-muted-foreground sm:col-span-3">O A1 deve pertencer ao CNPJ cadastrado na empresa. Salvar valida o arquivo, mas a autorização real depende da SEFAZ.</p><Button disabled={mutation.isPending||!file||!uf} onClick={()=>{void save().catch(e=>toast.error(errMsg(e)));}}>Salvar A1 com segurança</Button></div>}
    </>}
    <p className="text-xs text-muted-foreground">A busca percorre os lotes disponíveis de todos os meses, respeitando o próximo horário da SEFAZ. O filtro mensal organiza o histórico recebido, não muda a sequência fiscal. A distribuição mantém documentos por até 90 dias após recepção no Ambiente Nacional; notas mais antigas precisam de XML arquivado ou fornecido pelo emitente.</p>
    <p className="text-xs text-muted-foreground">Busca de notas de entrada e ciência por aprovação individual. Emissão de NF-e/NFC-e e confirmação conclusiva da operação ainda não estão disponíveis nesta conexão.</p>
  </Panel>;
}
