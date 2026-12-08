import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { fiscalActionAllowed, FISCAL_UFS, type FiscalStatus } from './fiscal-connector';
const schema = z.object({ companyId:z.string().uuid(),environment:z.enum(['teste','producao']),action:z.enum(['status','certificate','query','pending','delete','summaries','science','recipient_event','event_history','cadastro','csc','nfce_test']),testId:z.string().uuid().optional(),cscId:z.string().regex(/^\d{1,6}$/).optional(),csc:z.string().regex(/^[A-Za-z0-9]{16,36}$/).optional(),storeId:z.string().uuid().optional(),uf:z.string().refine(v=>FISCAL_UFS.some(([code])=>code===v)).optional(),pfx:z.string().max(90000).optional(),password:z.string().max(256).optional(),accessKey:z.string().regex(/^\d{44}$/).optional(),approved:z.literal(true).optional(),cursor:z.string().regex(/^\d{1,15}$/).optional(),eventType:z.enum(['210220','210240']).optional(),justification:z.string().trim().max(255).optional() });
export type FiscalConnectorInput = z.input<typeof schema>;
export const fiscalConnector = createServerFn({ method:'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>schema.parse(input))
  .handler(async ({ data,context }):Promise<FiscalStatus> => {
    const { data: owner,error:ownerError }=await context.supabase.rpc('is_owner',{_company:data.companyId});
    const { data: manager,error:managerError }=await context.supabase.rpc('has_role',{_user_id:context.userId,_company:data.companyId,_role:'gerente_geral'});
    if(ownerError||managerError||!fiscalActionAllowed(data.action,!!owner,!!manager))throw new Error('Sem permissão para esta operação fiscal');
    if(data.action==='status' && (!process.env['FISCAL_CONNECTOR_URL']||!process.env['FISCAL_CONNECTOR_SECRET']))return {configured:false,registered:false};
    const {data:company,error}=await context.supabase.from('companies').select('cnpj').eq('id',data.companyId).single();
    if(error)throw new Error('Não foi possível consultar a empresa');
    const cnpj=company.cnpj?.replace(/\D/g,'');
    if(!cnpj||cnpj.length!==14)throw new Error('Cadastre o CNPJ da empresa antes de conectar a SEFAZ');
    const { connectorCommand }=await import('./fiscal-connector.server');
    let approvalId:string|undefined;
    if(data.action==='event_history'&&!data.accessKey)throw new Error('Informe a chave da nota para consultar o histórico');
    if(data.action==='recipient_event') {
      if(data.approved!==true||!data.accessKey||!data.eventType)throw new Error('A manifestação exige sua aprovação individual para esta nota');
      const reason=data.justification?.trim()??'';
      if((data.eventType==='210240'&&(reason.length<15||reason.length>255))||(data.eventType==='210220'&&reason)||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(reason))throw new Error('Operação não realizada exige justificativa de 15 a 255 caracteres');
      const {data:approval,error:approvalError}=await context.supabase.rpc('fiscal_manifestation_approval',{p_company:data.companyId,p_environment:data.environment,p_key:data.accessKey,p_event:data.eventType,p_justification:reason});
      if(approvalError||!approval)throw new Error('Não foi possível registrar sua aprovação. Nenhuma manifestação foi enviada');
      approvalId=approval;
    }
    if(data.action==='science') {
      if(data.approved!==true||!data.accessKey)throw new Error('A ciência exige sua aprovação individual para esta nota');
      const {data:approval,error:approvalError}=await context.supabase.rpc('fiscal_science_approval',{p_company:data.companyId,p_environment:data.environment,p_key:data.accessKey});
      if(approvalError||!approval)throw new Error('Não foi possível registrar sua aprovação. Nenhuma ciência foi enviada');
      approvalId=approval;
    }
    const payload={...data,cnpj,...(approvalId?{actorId:context.userId,approvalId}:{})};
    if(data.action==='nfce_test' && (data.environment!=='teste'||!data.testId))throw new Error('A NFC-e de teste só pode ser emitida em homologação');
    if(data.action==='csc' && (!data.cscId||!data.csc))throw new Error('Informe o ID do CSC e o código CSC');
    if(data.action==='certificate' && (!data.pfx||data.password===undefined||!data.uf))throw new Error('Informe o A1, a senha e o estado da empresa');
    if(['query','pending'].includes(data.action)){
      if(!data.storeId)throw new Error('Escolha a loja para receber as notas');
      const {data:store,error:storeError}=await context.supabase.from('stores').select('id').eq('id',data.storeId).eq('company_id',data.companyId).eq('active',true).maybeSingle();
      if(storeError||!store)throw new Error('Loja inválida');
    }
    const result=await connectorCommand(payload);
    let imported=0;const errors:string[]=[],acked:string[]=[];
    for(const doc of result.documents??[]){
      if(!doc.accessKey){errors.push('Nota sem chave de acesso válida');continue;}
      const {data:existing,error:lookupError}=await context.supabase.from('incoming_invoices').select('id').eq('company_id',data.companyId).eq('access_key',doc.accessKey).maybeSingle();
      if(lookupError){errors.push('Não foi possível verificar uma nota já recebida');continue;}
      if(existing){acked.push(doc.nsu);continue;}
      const {error:importError}=await context.supabase.rpc('import_incoming_invoice',{p_store:data.storeId!,p_xml:doc.xml});
      if(importError){
        // Another user may have imported the same note concurrently. Only acknowledge a persisted row.
        const {data:saved}=await context.supabase.from('incoming_invoices').select('id').eq('company_id',data.companyId).eq('access_key',doc.accessKey).maybeSingle();
        if(saved)acked.push(doc.nsu);else errors.push('Uma nota não pôde ser importada e permanece no conector para nova tentativa');
      }else{imported++;acked.push(doc.nsu);}
    }
    if(acked.length)await connectorCommand({companyId:data.companyId,cnpj,environment:data.environment,action:'ack',nsus:acked});
    if(data.action==='certificate'||data.action==='delete'){
      const {error:auditError}=await context.supabase.rpc('fiscal_connector_audit',{p_company:data.companyId,p_action:data.action,p_environment:data.environment});
      if(auditError)throw new Error('Operação realizada, mas não foi possível registrar o histórico');
    }
    return {configured:true,registered:result.registered,...(result.nfce?{nfce:result.nfce}:{}),...(result.cscId?{cscId:result.cscId,cscUpdatedAt:result.cscUpdatedAt}:{}),...(result.validUntil?{validUntil:result.validUntil}:{}),...(result.nextAt!==undefined?{nextAt:result.nextAt}:{}),...(result.nsu!==undefined?{nsu:result.nsu}:{}),...(result.summaries!==undefined?{summaries:result.summaries}:{}),...(result.summaryRows?{summaryRows:result.summaryRows}:{}),...(result.nextCursor?{nextCursor:result.nextCursor}:{}),...(result.manifestation?{manifestation:result.manifestation}:{}),...(result.eventHistory?{eventHistory:result.eventHistory}:{}),...(result.eventEligible!==undefined?{eventEligible:result.eventEligible}:{}),...(result.recipientEvent?{recipientEvent:result.recipientEvent}:{}),...(result.cadastro?{cadastro:result.cadastro}:{}),pending:Math.max(0,(result.pending??0)-acked.length),imported,errors};
  });
