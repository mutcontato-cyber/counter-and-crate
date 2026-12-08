import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { SignedXml } from 'xml-crypto';
import forge from 'node-forge';
import { fixture } from './certificate-fixture.mjs';
import { Store } from '../store.mjs';
import { scopeOf,parseXml,HOUR } from '../core.mjs';
import { signScience,readScienceResponse,readContract,sendScience,validKey } from '../event.mjs';
function makeKey(number='000000001') { const base=['35','2612','12345678000199','55','001',number,'1','12345678'].join('');let total=0,w=2;for(let i=42;i>=0;i--){total+=Number(base[i])*w;w=w===9?2:w+1;}const dv=11-total%11;return base+(dv>=10?0:dv); }
const key=makeKey(),otherKey=makeKey('000000002'),actor=randomUUID();
const config={companyId:'11111111-1111-4111-8111-111111111111',cnpj:'12345678000199',environment:'producao',uf:'35'};
const response=(code='135',overrides={})=>{const r={tpAmb:'1',cOrgao:'91',cStat:code,chNFe:key,tpEvento:'210210',nSeqEvento:'1',CNPJDest:config.cnpj,nProt:'123456789012345',dhRegEvento:new Date().toISOString(),...overrides};return '<retEnvEvento xmlns="http://www.portalfiscal.inf.br/nfe"><cStat>128</cStat><retEvento><infEvento>'+Object.entries(r).map(([k,v])=>`<${k}>${v}</${k}>`).join('')+'</infEvento></retEvento></retEnvEvento>';};
function setup(){const db=new Store(':memory:',randomBytes(32)),scope=scopeOf(config);const pfx=fixture();db.save(scope,{...config,password:'fixture-only'},pfx,'2099-01-01T00:00:00Z');db.finish(scope,{nsu:'1',nextAt:Date.now()+HOUR,documents:[{nsu:'1',kind:'resumo',accessKey:key,xml:`<resNFe><chNFe>${key}</chNFe><xNome>Fornecedor de teste</xNome><CNPJ>98765432000188</CNPJ><vNF>15.00</vNF><cSitNFe>1</cSitNFe></resNFe>`}]});return {db,scope,pfx};}
const approval=()=>({...config,action:'science',accessKey:key,approved:true,actorId:actor,approvalId:randomUUID()});

test('assina somente ciência 210210, referência exata e assinatura válida após SOAP',()=>{
 assert.equal(validKey(key),true);const {db,pfx}=setup();
 const xml=signScience(config,pfx,'fixture-only',key),sig=xml.match(/<Signature\b[\s\S]*?<\/Signature>/)?.[0];assert.ok(sig);
 const parsed=parseXml(xml);assert.ok(parsed.Envelope.Body.nfeDadosMsg.envEvento.evento.infEvento);
 const p12=forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(pfx.toString('binary')),false,'fixture-only');const cert=p12.getBags({bagType:forge.pki.oids.certBag})[forge.pki.oids.certBag][0].cert;
 const verifier=new SignedXml({publicCert:forge.pki.certificateToPem(cert)});verifier.loadSignature(sig);assert.equal(verifier.checkSignature(xml),true);
 assert.match(xml,new RegExp('URI="#ID210210'+key+'01"'));assert.match(xml,/<tpEvento>210210<\/tpEvento>/);assert.doesNotMatch(xml,/<tpEvento>210200/);
 assert.equal(verifier.checkSignature(xml.replace('<CNPJ>'+config.cnpj,'<CNPJ>99999999999999')),false);db.db.close();
});
test('usa apenas a operação SOAP 1.2 verificada no contrato nacional',()=>{
 const ns='http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4';const wsdl=`<wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/" xmlns:s12="http://schemas.xmlsoap.org/wsdl/soap12/" targetNamespace="${ns}"><wsdl:binding><s12:binding/><wsdl:operation><s12:operation soapAction="${ns}/nfeRecepcaoEventoNF"/></wsdl:operation></wsdl:binding></wsdl:definitions>`;
 assert.equal(readContract(wsdl),ns+'/nfeRecepcaoEventoNF');assert.throws(()=>readContract(wsdl.replace('nfeRecepcaoEventoNF','sendArbitrary')));
});
test('135 exige correlação e protocolo, 136 não é vinculação e 573 não é aceite',()=>{
 assert.equal(readScienceResponse(response(),config,key).state,'accepted');assert.equal(readScienceResponse(response('136'),config,key).state,'unlinked');assert.equal(readScienceResponse(response('573'),config,key).state,'duplicate');
 for(const override of [{chNFe:otherKey},{tpEvento:'210200'},{tpAmb:'2'},{CNPJDest:'99999999999999'},{nSeqEvento:'2'},{nProt:''},{dhRegEvento:''}])assert.throws(()=>readScienceResponse(response('135',override),config,key));
 assert.throws(()=>readScienceResponse('<retEnvEvento><cStat>128</cStat></retEnvEvento>',config,key));assert.throws(()=>readScienceResponse('<Envelope><Fault/></Envelope>',config,key));
 assert.throws(()=>readScienceResponse(response().replace('</retEvento>','</retEvento><retEvento><infEvento/></retEvento>'),config,key));
});
test('nenhum evento é enviado sem aprovação individual ou para nota de outra empresa',async()=>{
 const {db}=setup();let sends=0;const send=async()=>{sends++;return response();};
 await assert.rejects(sendScience(db,{...approval(),approved:false},send));await assert.rejects(sendScience(db,{...approval(),companyId:randomUUID()},send));await assert.rejects(sendScience(db,{...approval(),accessKey:otherKey},send));assert.equal(sends,0);db.db.close();
});
test('aprovação e recibo persistem, repetição não reenvia e NSU/intervalo não mudam',async()=>{
 const {db,scope}=setup(),before=db.status(scope);let sends=0;const send=async()=>{sends++;return response();};const a=approval();
 assert.equal((await sendScience(db,a,send)).state,'accepted');assert.equal((await sendScience(db,approval(),send)).state,'accepted');assert.equal(sends,1);
 assert.equal(db.science(scope,key).actor,actor);assert.equal(db.status(scope).nsu,before.nsu);assert.equal(db.status(scope).nextAt,before.nextAt);
 const attempt=db.db.prepare('SELECT request,receipt FROM science_attempts WHERE approval=?').get(a.approvalId);assert.ok(attempt.request);assert.ok(attempt.receipt);assert.equal(Buffer.from(attempt.request).includes(Buffer.from('infEvento')),false);db.db.close();
});
test('timeout mantém resultado desconhecido e nova aprovação reutiliza o evento original',async()=>{
 const {db,scope}=setup();let first;
 const result=await sendScience(db,approval(),async(_c,_p,_pw,xml)=>{first=xml;throw new Error('timeout');});assert.equal(result.state,'uncertain');assert.equal(db.science(scope,key).state,'uncertain');
 const retry=await sendScience(db,approval(),async(_c,_p,_pw,xml)=>{assert.equal(xml,first);return response('573');});assert.equal(retry.state,'duplicate');db.db.close();
});
test('aprovações simultâneas compartilham trava e não duplicam envio',async()=>{
 const {db}=setup();let finish;const pending=new Promise(r=>{finish=r;});let sends=0;
 const first=sendScience(db,approval(),async()=>{sends++;return pending;});await assert.rejects(sendScience(db,approval(),async()=>response()),/andamento/);finish(response());await first;assert.equal(sends,1);db.db.close();
});
test('resumos são paginados e deixam de aguardar XML quando a nota completa chega',()=>{
 const {db,scope}=setup();assert.equal(db.summaries(scope).summaryRows[0].accessKey,key);assert.equal(db.summaries(scope,'1').summaryRows.length,0);assert.throws(()=>db.summaries(scope,'invalid'));
 db.finish(scope,{nsu:'2',nextAt:0,documents:[{nsu:'2',kind:'nfe',accessKey:key,xml:'<nfeProc/>'}]});assert.equal(db.summaries(scope).summaryRows.length,0);assert.equal(db.status(scope).summaries,0);db.db.close();
});
test('um resumo novo substitui o anterior sem permitir ciência de nota cancelada',async()=>{
 const {db,scope}=setup();db.finish(scope,{nsu:'2',nextAt:0,documents:[{nsu:'2',kind:'resumo',accessKey:key,xml:`<resNFe><chNFe>${key}</chNFe><cSitNFe>2</cSitNFe></resNFe>`}]});
 assert.equal(db.status(scope).summaries,1);assert.equal(db.summaries(scope).summaryRows.length,1);assert.equal(db.summary(scope,key).cSitNFe,'2');
 let sends=0;await assert.rejects(sendScience(db,approval(),async()=>{sends++;return response();}));assert.equal(sends,0);db.db.close();
});