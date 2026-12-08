import { scopeOf, UUID, validateCertificate } from './core.mjs';
import { validKey, signManifestation, readManifestationResponse, eventRequest } from './event.mjs';

export function recipientEligible(store, data) {
  const scope=scopeOf(data), key=data.accessKey;
  if(!validKey(key))return false;
  const summary=store.summary(scope,key);
  if(summary)return summary.chNFe===key && summary.cSitNFe==='1';
  const invoice=store.fullInvoice(scope,key), info=invoice?.NFe?.infNFe;
  return !!(info?.['@_Id']==='NFe'+key && info.dest?.CNPJ===data.cnpj && info.ide?.tpAmb===(data.environment==='producao'?'1':'2') && invoice.protNFe?.infProt?.cStat==='100');
}

export function recipientStatus(store, data) {
  if(!validKey(data.accessKey))throw new Error('Dados fiscais: chave inválida');
  return { eventEligible:recipientEligible(store,data), eventHistory:store.recipientHistory(scopeOf(data),data.accessKey) };
}

export async function sendRecipient(store, data, send=eventRequest) {
  const scope=scopeOf(data), key=data.accessKey, eventType=data.eventType;
  const reason=typeof data.justification==='string'?data.justification.trim():'';
  if(data.approved!==true||!UUID.test(data.actorId??'')||!UUID.test(data.approvalId??'')||!validKey(key)||!['210220','210240'].includes(eventType))throw new Error('Dados fiscais: manifestação exige aprovação individual válida');
  if((eventType==='210240'&&(reason.length<15||reason.length>255))||(eventType==='210220'&&reason)||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(reason))throw new Error('Dados fiscais: operação não realizada exige justificativa de 15 a 255 caracteres');
  if(!recipientEligible(store,data))throw new Error('Documento fiscal autorizado não encontrado para este destinatário no conector');
  const tenant=store.get(scope);
  if(!tenant?.enabled||Date.parse(tenant.valid_until)<=Date.now())throw new Error('Cadastre um certificado A1 válido');
  if(!store.acquireEvent(scope,Date.now()))throw new Error('Consulta em andamento. Aguarde antes de manifestar');
  let approved=false, received;
  try {
    const previous=store.recipientHistory(scope,key).find(r=>r.state!=='rejected');
    if(previous) {
      if(previous.eventType===eventType)return previous;
      throw new Error('Aguarde: existe uma manifestação conclusiva registrada ou incerta. Confira o histórico antes de retificar com seu contador');
    }
    const credentials=store.credentials(scope);
    validateCertificate(credentials.pfx,credentials.password,data.cnpj);
    const signed=signManifestation(data,credentials.pfx,credentials.password,key,eventType,reason);
    store.approveRecipient(scope,key,eventType,reason,data.actorId,data.approvalId,Date.now());approved=true;
    store.saveRecipientRequest(scope,data.approvalId,signed);
    received=await send(data,credentials.pfx,credentials.password,signed);
    const result=readManifestationResponse(received,data,key,eventType);
    store.finishRecipient(scope,data.approvalId,result,received);
    return {...result,eventType,justification:reason};
  } catch(error) {
    if(approved){const result={state:'uncertain',eventType,justification:reason};store.finishRecipient(scope,data.approvalId,result,received);return result;}
    throw error;
  } finally { store.releaseEvent(scope); }
}