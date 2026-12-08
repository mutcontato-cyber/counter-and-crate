import { request } from 'node:https';
import { XMLParser } from 'fast-xml-parser';
import { SignedXml } from 'xml-crypto';
import forge from 'node-forge';
import { parseXml, validateCertificate, scopeOf, UUID } from './core.mjs';

const NFE='http://www.portalfiscal.inf.br/nfe';
const SERVICE=NFE+'/wsdl/NFeRecepcaoEvento4';
const C14N='http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
const DS='http://www.w3.org/2000/09/xmldsig#';
const PATH='/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx';
const contracts=new Map();
const asArray=v=>v===undefined?[]:Array.isArray(v)?v:[v];

export function validKey(key) {
  if(!/^\d{44}$/.test(key??'')||key.slice(20,22)!=='55')return false;
  let sum=0,weight=2;for(let i=42;i>=0;i--){sum+=Number(key[i])*weight;weight=weight===9?2:weight+1;}
  const digit=11-sum%11;return Number(key[43])===(digit>=10?0:digit);
}
export function readContract(xml) {
  parseXml(xml);
  const tree=new XMLParser({ignoreAttributes:false,parseTagValue:false}).parse(xml);
  const rootEntry=Object.entries(tree).find(([k])=>k.split(':').pop()==='definitions');
  if(!rootEntry)throw new Error('SEFAZ: contrato do serviço de eventos inválido');
  const [name,root]=rootEntry,wsdl=name.includes(':')?name.split(':')[0]+':':'';
  const soapNs=Object.entries(root).find(([k,v])=>k.startsWith('@_xmlns:')&&v==='http://schemas.xmlsoap.org/wsdl/soap12/');
  if(!soapNs||root['@_targetNamespace']!==SERVICE)throw new Error('SEFAZ: contrato SOAP de eventos inválido');
  const prefix=soapNs[0].slice('@_xmlns:'.length)+':',actions=[];
  for(const binding of asArray(root[wsdl+'binding'])) {
    if(binding[prefix+'binding']===undefined)continue;
    for(const operation of asArray(binding[wsdl+'operation'])) {
      const action=operation[prefix+'operation']?.['@_soapAction'];
      if([SERVICE+'/nfeRecepcaoEventoNF',SERVICE+'/nfeRecepcaoEvento'].includes(action))actions.push(action);
    }
  }
  const action=actions.includes(SERVICE+'/nfeRecepcaoEventoNF')?SERVICE+'/nfeRecepcaoEventoNF':actions[0];
  if(!action)throw new Error('SEFAZ: operação de eventos não encontrada no contrato oficial');
  return action;
}
function transport(host,path,method,pfx,password,body='',action='') {
  return new Promise((resolve,reject)=>{
    const req=request({hostname:host,path,method,pfx,passphrase:password,minVersion:'TLSv1.2',rejectUnauthorized:true,headers:method==='POST'?{'Content-Type':`application/soap+xml; charset=utf-8; action="${action}"`,'Content-Length':Buffer.byteLength(body)}:{}},res=>{
      let size=0;const chunks=[];
      res.on('data',c=>{size+=c.length;if(size>2000000)req.destroy();else chunks.push(c);});
      res.on('error',()=>reject(new Error('SEFAZ: falha ao receber evento')));
      res.on('end',()=>res.statusCode===200?resolve(Buffer.concat(chunks).toString('utf8')):reject(new Error('SEFAZ: serviço de eventos indisponível ou certificado recusado')));
    });
    const timer=setTimeout(()=>req.destroy(),method==='GET'?10000:35000);
    req.on('close',()=>clearTimeout(timer));req.on('error',()=>reject(new Error('SEFAZ: não foi possível confirmar o resultado do envio')));req.end(body);
  });
}
export async function eventContract(config,pfx,password) {
  const host=config.environment==='producao'?'www.nfe.fazenda.gov.br':'hom1.nfe.fazenda.gov.br';
  const cached=contracts.get(host);if(cached&&cached.expires>Date.now())return cached.action;
  const action=readContract(await transport(host,PATH+'?WSDL','GET',pfx,password));
  contracts.set(host,{action,expires:Date.now()+3600000});return action;
}
export function signScience(config,pfx,password,key,now=Date.now()) {
  return signManifestation(config,pfx,password,key,'210210','',now);
}
export function signManifestation(config,pfx,password,key,eventType,justification='',now=Date.now()) {
  const descriptions={'210210':'Ciencia da Operacao','210220':'Desconhecimento da Operacao','210240':'Operacao nao Realizada'};
  if(!Object.hasOwn(descriptions,eventType))throw new Error('Dados fiscais: evento não permitido');
  const reason=String(justification).trim();
  if((eventType==='210240'&&(reason.length<15||reason.length>255))||(eventType!=='210240'&&reason))throw new Error('Dados fiscais: justificativa inválida');
  const escape=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(reason))throw new Error('Dados fiscais: justificativa inválida');
  if(!validKey(key)||!['teste','producao'].includes(config.environment))throw new Error('Chave fiscal inválida');
  validateCertificate(pfx,password,config.cnpj,now);
  const p12=forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(pfx.toString('binary')),false,password);
  const certs=p12.getBags({bagType:forge.pki.oids.certBag})[forge.pki.oids.certBag]??[];
  const keys=[forge.pki.oids.pkcs8ShroudedKeyBag,forge.pki.oids.keyBag].flatMap(bagType=>p12.getBags({bagType})[bagType]??[]).map(b=>b.key).filter(Boolean);
  const cert=certs.map(b=>b.cert).find(c=>c&&keys.some(k=>k.n?.compareTo(c.publicKey.n)===0));
  const privateKey=keys.find(k=>k.n?.compareTo(cert?.publicKey.n)===0);
  if(!cert||!privateKey)throw new Error('A1 sem chave de assinatura');
  const id='ID'+eventType+key+'01',timestamp=new Date(now).toISOString().replace(/\.\d{3}Z$/,'+00:00');
  const xml=`<envEvento xmlns="${NFE}" versao="1.00"><idLote>${now}</idLote><evento versao="1.00"><infEvento Id="${id}"><cOrgao>91</cOrgao><tpAmb>${config.environment==='producao'?1:2}</tpAmb><CNPJ>${config.cnpj}</CNPJ><chNFe>${key}</chNFe><dhEvento>${timestamp}</dhEvento><tpEvento>${eventType}</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>${descriptions[eventType]}</descEvento>${eventType==='210240'?`<xJust>${escape(reason)}</xJust>`:''}</detEvento></infEvento></evento></envEvento>`;
  const signer=new SignedXml({privateKey:forge.pki.privateKeyToPem(privateKey),publicCert:forge.pki.certificateToPem(cert),canonicalizationAlgorithm:C14N,signatureAlgorithm:DS+'rsa-sha1'});
  signer.addReference({xpath:`//*[local-name()='infEvento' and @Id='${id}']`,transforms:[DS+'enveloped-signature',C14N],digestAlgorithm:DS+'sha1',uri:id});
  signer.computeSignature(xml,{location:{reference:"//*[local-name()='infEvento']",action:'after'}});
  // Reset default namespaces at each SOAP layer; do not inherit extra prefixes into inclusive C14N.
  return `<Envelope xmlns="http://www.w3.org/2003/05/soap-envelope"><Body><nfeDadosMsg xmlns="${SERVICE}">${signer.getSignedXml()}</nfeDadosMsg></Body></Envelope>`;
}
export function readScienceResponse(xml,config,key) { return readManifestationResponse(xml,config,key,'210210'); }
export function readManifestationResponse(xml,config,key,eventType) {
  const tree=parseXml(xml);
  function find(node,label) {if(!node||typeof node!=='object')return [];return [...(node[label]?asArray(node[label]):[]),...Object.entries(node).filter(([k])=>k!==label).flatMap(([,v])=>find(v,label))];}
  if(find(tree,'Fault').length)throw new Error('SEFAZ: falha no processamento do evento');
  const batches=find(tree,'retEnvEvento');
  if(batches.length!==1||batches[0].cStat!=='128')throw new Error('SEFAZ: lote de eventos não processado');
  const events=asArray(batches[0].retEvento);
  if(events.length!==1)throw new Error('SEFAZ: resposta de evento ambígua');
  const r=events[0].infEvento;
  if(!r||r.tpAmb!==(config.environment==='producao'?'1':'2')||r.cOrgao!=='91'||r.chNFe!==key||r.tpEvento!==eventType||r.nSeqEvento!=='1'||(r.CNPJDest&&r.CNPJDest!==config.cnpj)||!/^[0-9]{3}$/.test(r.cStat??''))throw new Error('SEFAZ: resposta não corresponde à nota aprovada');
  if(['135','136'].includes(r.cStat)) {
    if(!/^\d{15}$/.test(r.nProt??'')||!r.dhRegEvento||!Number.isFinite(Date.parse(r.dhRegEvento)))throw new Error('SEFAZ: recibo do evento incompleto');
    return {state:r.cStat==='135'?'accepted':'unlinked',code:r.cStat,protocol:r.nProt};
  }
  return {state:r.cStat==='573'?'duplicate':'rejected',code:r.cStat};
}
export async function eventRequest(config,pfx,password,signed) {
  const action=await eventContract(config,pfx,password),host=config.environment==='producao'?'www.nfe.fazenda.gov.br':'hom1.nfe.fazenda.gov.br';
  return transport(host,PATH,'POST',pfx,password,signed,action);
}
export async function sendScience(store,data,send=eventRequest) {
  const scope=scopeOf(data),key=data.accessKey;
  if(data.approved!==true||!UUID.test(data.actorId??'')||!UUID.test(data.approvalId??'')||!validKey(key))throw new Error('Ciência exige aprovação individual válida');
  const summary=store.summary(scope,key);
  if(!summary||summary.chNFe!==key||summary.cSitNFe!=='1')throw new Error('Resumo autorizado não encontrado nesta empresa');
  const tenant=store.get(scope);
  if(!tenant?.enabled||Date.parse(tenant.valid_until)<=Date.now())throw new Error('Cadastre um certificado A1 válido');
  const old=store.science(scope,key),original=store.scienceRequest(scope,key);
  if(['accepted','unlinked'].includes(old?.state))return old;
  if(!store.acquireEvent(scope,Date.now()))throw new Error('Consulta em andamento. Aguarde antes de manifestar');
  let approved=false,received;
  try {
    if(store.recipientHistory(scope,key).some(event=>event.state!=='rejected'))throw new Error('Aguarde: existe uma manifestação conclusiva registrada ou incerta para esta nota');
    store.approveScience(scope,key,data.actorId,data.approvalId,Date.now());approved=true;
    const credentials=store.credentials(scope);
    validateCertificate(credentials.pfx,credentials.password,data.cnpj);
    const signed=original??signScience(data,credentials.pfx,credentials.password,key);
    store.saveScienceRequest(scope,data.approvalId,signed);
    received=await send(data,credentials.pfx,credentials.password,signed);
    const result=readScienceResponse(received,data,key);
    store.finishScience(scope,key,data.approvalId,result,received);return result;
  }catch {
    if(approved){const result={state:'uncertain'};store.finishScience(scope,key,data.approvalId,result,received);return result;}
    throw new Error('Não foi possível registrar a aprovação individual');
  }finally{store.releaseEvent(scope);}
}