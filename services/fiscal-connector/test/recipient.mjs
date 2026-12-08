import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { SignedXml } from 'xml-crypto';
import forge from 'node-forge';
import { fixture } from './certificate-fixture.mjs';
import { Store } from '../store.mjs';
import { scopeOf, parseXml, HOUR } from '../core.mjs';
import { signManifestation, readManifestationResponse, sendScience } from '../event.mjs';
import { sendRecipient, recipientEligible } from '../recipient.mjs';

const base='3526121234567800019955001000000001112345678';
let total=0,weight=2;for(let i=42;i>=0;i--){total+=Number(base[i])*weight;weight=weight===9?2:weight+1;}
const digit=11-total%11,key=base+(digit>=10?0:digit);
const config={companyId:'11111111-1111-4111-8111-111111111111',cnpj:'12345678000199',environment:'producao',uf:'35'};
const reason='Recusei toda a entrega: produtos <danificados> & embalagens abertas.';
function response(eventType,code='135',overrides={}){const r={tpAmb:'1',cOrgao:'91',cStat:code,chNFe:key,tpEvento:eventType,nSeqEvento:'1',CNPJDest:config.cnpj,nProt:'123456789012345',dhRegEvento:new Date().toISOString(),...overrides};return '<retEnvEvento><cStat>128</cStat><retEvento><infEvento>'+Object.entries(r).map(([k,v])=>`<${k}>${v}</${k}>`).join('')+'</infEvento></retEvento></retEnvEvento>';}
const approval=(eventType='210240')=>({...config,accessKey:key,eventType,justification:eventType==='210240'?reason:'',approved:true,actorId:randomUUID(),approvalId:randomUUID()});
function setup(){const db=new Store(':memory:',randomBytes(32)),scope=scopeOf(config),pfx=fixture();db.save(scope,{...config,password:'fixture-only'},pfx,'2099-01-01T00:00:00Z');db.finish(scope,{nsu:'9',nextAt:Date.now()+HOUR,documents:[{nsu:'9',kind:'resumo',accessKey:key,xml:`<resNFe><chNFe>${key}</chNFe><cSitNFe>1</cSitNFe></resNFe>`}]});return {db,scope,pfx};}

for(const eventType of ['210220','210240'])test(`assina apenas ${eventType}, preservando a justificativa e referência fiscal`,()=>{
  const {db,pfx}=setup(),xml=signManifestation(config,pfx,'fixture-only',key,eventType,eventType==='210240'?reason:'');
  const event=parseXml(xml).Envelope.Body.nfeDadosMsg.envEvento.evento.infEvento;
  assert.equal(event.tpEvento,eventType);assert.equal(event['@_Id'],'ID'+eventType+key+'01');
  assert.equal(event.detEvento.xJust,eventType==='210240'?reason:undefined);assert.doesNotMatch(xml,/<tpEvento>(110111|210200)<\/tpEvento>/);
  const p12=forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(pfx.toString('binary')),false,'fixture-only'),cert=p12.getBags({bagType:forge.pki.oids.certBag})[forge.pki.oids.certBag][0].cert;
  const verifier=new SignedXml({publicCert:forge.pki.certificateToPem(cert)});verifier.loadSignature(xml.match(/<Signature\b[\s\S]*?<\/Signature>/)[0]);assert.equal(verifier.checkSignature(xml),true);db.db.close();
});
test('recusa total exige 15 a 255 caracteres e outros eventos não recebem justificativa',()=>{
  const {db,pfx}=setup();for(const invalid of ['curta','x'.repeat(256),'recusa total\u0001 inválida'])assert.throws(()=>signManifestation(config,pfx,'fixture-only',key,'210240',invalid));
  assert.throws(()=>signManifestation(config,pfx,'fixture-only',key,'210220',reason));assert.throws(()=>signManifestation(config,pfx,'fixture-only',key,'110111',reason));db.db.close();
});
test('não envia sem consentimento, para outra empresa ou outra situação fiscal',async()=>{
  const {db,scope}=setup();let sends=0;const send=async()=>{sends++;return response('210240');};
  await assert.rejects(()=>sendRecipient(db,{...approval(),approved:false},send));
  await assert.rejects(()=>sendRecipient(db,{...approval(),companyId:randomUUID()},send));
  await assert.rejects(()=>sendRecipient(db,{...approval(),environment:'teste'},send));
  db.finish(scope,{nsu:'10',nextAt:Date.now()+HOUR,documents:[{nsu:'10',kind:'resumo',accessKey:key,xml:`<resNFe><chNFe>${key}</chNFe><cSitNFe>3</cSitNFe></resNFe>`}]});
  await assert.rejects(()=>sendRecipient(db,approval(),send));assert.equal(sends,0);db.db.close();
});
test('registra consentimento antes do envio, guarda recibo criptografado e preserva NSU e intervalo',async()=>{
  const {db,scope}=setup(),before=db.get(scope);let sends=0;
  const send=async()=>{sends++;assert.equal(db.recipientHistory(scope,key)[0].state,'sending');return response('210240');};
  assert.equal((await sendRecipient(db,approval(),send)).state,'accepted');
  assert.equal((await sendRecipient(db,approval(),send)).state,'accepted');assert.equal(sends,1);
  const saved=db.db.prepare('SELECT request,receipt,justification FROM recipient_attempts').get();assert.ok(saved.request);assert.ok(saved.receipt);assert.equal(saved.justification.includes(Buffer.from(reason)),false);
  assert.equal(db.recipientHistory(scope,key)[0].justification,reason);assert.equal(db.get(scope).nsu,before.nsu);assert.equal(db.get(scope).next_at,before.next_at);
  await assert.rejects(()=>sendRecipient(db,approval('210220'),send));assert.equal(sends,1);
  await assert.rejects(()=>sendScience(db,{...approval(),action:'science'},send));assert.equal(sends,1);db.db.close();
});
test('resultado incerto não é reenviado nem substituído por outra declaração',async()=>{
  const {db}=setup();let sends=0;const send=async()=>{sends++;throw new Error('timeout');};
  assert.equal((await sendRecipient(db,approval(),send)).state,'uncertain');assert.equal((await sendRecipient(db,approval(),send)).state,'uncertain');
  await assert.rejects(()=>sendRecipient(db,approval('210220'),send));assert.equal(sends,1);db.db.close();
});
test('duas aprovações concorrentes nunca enviam duas declarações',async()=>{
  const {db}=setup();let release,sends=0;const wait=new Promise(resolve=>{release=resolve;});
  const first=sendRecipient(db,approval(),async()=>{sends++;await wait;return response('210240');});
  await assert.rejects(()=>sendRecipient(db,approval(),async()=>{sends++;return response('210240');}));release();await first;assert.equal(sends,1);db.db.close();
});
test('resposta deve corresponder à chave, tipo de evento, ambiente e destinatário',()=>{
  assert.equal(readManifestationResponse(response('210220'),config,key,'210220').state,'accepted');
  assert.equal(readManifestationResponse(response('210240','136'),config,key,'210240').state,'unlinked');
  assert.equal(readManifestationResponse(response('210240','573'),config,key,'210240').state,'duplicate');
  assert.equal(readManifestationResponse(response('210240','596'),config,key,'210240').state,'rejected');
  for(const override of [{tpEvento:'210200'},{tpAmb:'2'},{CNPJDest:'00000000000000'},{nProt:''}])assert.throws(()=>readManifestationResponse(response('210240','135',override),config,key,'210240'));
});
test('XML completo só permite manifestação para seu destinatário e ambiente',()=>{
  const {db,scope}=setup();db.db.prepare('DELETE FROM docs WHERE scope=?').run(scope);
  const xml=dest=>`<nfeProc><NFe><infNFe Id="NFe${key}"><ide><tpAmb>1</tpAmb></ide><dest><CNPJ>${dest}</CNPJ></dest></infNFe></NFe><protNFe><infProt><cStat>100</cStat></infProt></protNFe></nfeProc>`;
  db.finish(scope,{nsu:'10',nextAt:Date.now()+HOUR,documents:[{nsu:'10',kind:'nfe',accessKey:key,xml:xml('00000000000000')}]});assert.equal(recipientEligible(db,{...config,accessKey:key}),false);
  db.finish(scope,{nsu:'11',nextAt:Date.now()+HOUR,documents:[{nsu:'11',kind:'nfe',accessKey:key,xml:xml(config.cnpj)}]});assert.equal(recipientEligible(db,{...config,accessKey:key}),true);db.db.close();
});