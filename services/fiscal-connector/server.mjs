import { createServer } from 'node:http';
import { mkdirSync,chmodSync } from 'node:fs';
import { join } from 'node:path';
import { Store } from './store.mjs';
import { verify, scopeOf, validateCertificate, sefazRequest, readDistribution } from './core.mjs';
import { sendScience } from './event.mjs';
import { consultCadastro } from './cadastro.mjs';
import { emitNfce } from './nfce.mjs';
import { recipientStatus, sendRecipient } from './recipient.mjs';
const secret = process.env.FISCAL_CONNECTOR_SECRET, encodedKey = process.env.FISCAL_ENCRYPTION_KEY;
const encryptionKey=encodedKey?Buffer.from(encodedKey,/^[a-f\d]{64}$/i.test(encodedKey)?'hex':'base64'):null;
if (!secret || secret.length < 32 || encryptionKey?.length !== 32) throw new Error('Configure as chaves de autenticação e criptografia antes de iniciar');
const dir = process.env.DATA_DIR ?? '/data'; mkdirSync(dir,{recursive:true,mode:0o700});
const store = new Store(join(dir,'fiscal.sqlite'),encryptionKey);
chmodSync(join(dir,'fiscal.sqlite'),0o600);
async function sync(scope){
  const t=store.get(scope);if(!t?.enabled||!store.acquire(scope,Date.now()))return;
  try{if(Date.parse(t.valid_until)<=Date.now())throw new Error('Certificado vencido');const credentials=store.credentials(scope);const xml=await sefazRequest({cnpj:t.cnpj,uf:t.uf,environment:t.env},credentials.pfx,credentials.password,t.nsu);store.finish(scope,readDistribution(xml,t.nsu));}
  catch(e){store.fail(scope,Date.now());throw e;}
}
let sweeping=false;
async function sweep(){if(sweeping)return;sweeping=true;try{let after='';for(;;){const rows=store.ready(after,Date.now());if(!rows.length)break;for(const row of rows){after=row.scope;try{await sync(row.scope);}catch{/* Keep errors out of logs; retry after the persisted cooldown. */}}}}finally{sweeping=false;}}
if(process.env.AUTOMATIC_SYNC!=='false'){setInterval(()=>{void sweep();},3600000).unref();void sweep();}
createServer(async (req,res) => {
  const reply=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  if(req.url==='/health' && req.method==='GET')return reply(200,{ok:true});
  if(req.url!=='/v1/command' || req.method!=='POST')return reply(404,{error:'Não encontrado'});
  try {
    const chunks=[];let size=0;
    for await(const c of req){size+=c.length;if(size>120000)return reply(413,{error:'Arquivo acima do limite'});chunks.push(c);}
    const body=Buffer.concat(chunks).toString('utf8'); const nonce=verify(secret,req.headers,body);store.nonce(nonce,Date.now());
    const data=JSON.parse(body),scope=scopeOf(data);
    if(data.action==='status')return reply(200,store.status(scope));
    if(data.action==='cadastro')return reply(200,{...store.status(scope),cadastro:await consultCadastro(store,scope,data.force===true)});
    if(data.action==='summaries')return reply(200,{...store.status(scope),...store.summaries(scope,data.cursor??'0')});
    if(data.action==='science')return reply(200,{...store.status(scope),manifestation:await sendScience(store,data)});
    if(data.action==='event_history')return reply(200,{...store.status(scope),...recipientStatus(store,data)});
    if(data.action==='recipient_event')return reply(200,{...store.status(scope),recipientEvent:await sendRecipient(store,data),...recipientStatus(store,data)});
    if(data.action==='certificate'){
      if(typeof data.pfx!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(data.pfx))throw new Error('Arquivo A1 inválido');
      const pfx=Buffer.from(data.pfx,'base64');const meta=validateCertificate(pfx,data.password,data.cnpj);
      // Validate the UF and the request fields without sending a request.
      const { envelope }=await import('./core.mjs');envelope(data,'0');store.save(scope,data,pfx,meta.validUntil);return reply(200,store.status(scope));
    }
    if(data.action==='csc'){if(typeof data.cscId!=='string'||!/^\d{1,6}$/.test(data.cscId)||typeof data.csc!=='string'||!/^[A-Za-z0-9]{16,36}$/.test(data.csc))throw new Error('Dados fiscais do CSC inválidos');store.saveCsc(scope,data.cscId,data.csc);return reply(200,store.status(scope));}
    if(data.action==='nfce_test'){if(data.environment!=='teste')throw new Error('Operação inválida');return reply(200,{...store.status(scope),nfce:await emitNfce(store,{...data,saleRef:'test:'+data.testId,sale:{items:[{code:'TESTE',description:'Teste',ncm:'21069090',unit:'UN',quantity:1,unitPrice:1}],payments:[{method:'01',amount:1}]}})});}
    if(data.action==='nfce')return reply(200,{...store.status(scope),nfce:await emitNfce(store,data)});
    if(data.action==='delete'){store.remove(scope);return reply(200,{registered:false});}
    if(data.action==='ack'){
      if(!Array.isArray(data.nsus)||data.nsus.length>10||data.nsus.some(n=>!/^\d{1,15}$/.test(n)))throw new Error('Documentos inválidos');store.ack(scope,data.nsus);return reply(200,{ok:true});
    }
    if(!['query','pending'].includes(data.action))throw new Error('Operação inválida');
    const t=store.get(scope);if(!t||!t.enabled)throw new Error('Cadastre o certificado A1');
    if(data.action==='query')await sync(scope);
    return reply(200,{...store.status(scope),documents:store.pending(scope)});
  } catch(e) { const allowed=/^(Acesso não autorizado|Solicitação já utilizada|Empresa ou ambiente inválido|Certificado|O CNPJ|A1 |Não foi possível|Dados fiscais|XML fiscal|SEFAZ|Sequência fiscal|Documento fiscal|Lote fiscal|Arquivo A1|Operação inválida|Documentos inválidos|Cadastre|Aguarde|Consulta em andamento|Falha|Tempo)/; const message=allowed.test(e.message)?e.message:'Não foi possível processar a solicitação fiscal';reply(/Acesso|já utilizada/.test(message)?401:400,{error:message}); }
}).listen(Number(process.env.PORT ?? 3000),process.env.HOST ?? '0.0.0.0');
