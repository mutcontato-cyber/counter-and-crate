import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { signature,verify,encrypt,decrypt,scopeOf,envelope,readDistribution,parseXml,HOUR,validateCertificate } from '../core.mjs';
import { Store } from '../store.mjs';
const companyA='11111111-1111-4111-8111-111111111111',companyB='22222222-2222-4222-8222-222222222222';
const config=(companyId=companyA,cnpj='12345678000199')=>({companyId,cnpj,environment:'producao',uf:'35',password:'test-only'});
const response=(code,last,max,docs='')=>`<s:Envelope xmlns:s="urn:soap"><s:Body><retDistDFeInt><cStat>${code}</cStat><ultNSU>${last}</ultNSU><maxNSU>${max}</maxNSU><loteDistDFeInt>${docs}</loteDistDFeInt></retDistDFeInt></s:Body></s:Envelope>`;
function setup(){const db=new Store(':memory:',randomBytes(32));const a=config(),b=config(companyB,'98765432000188');for(const d of [a,b])db.save(scopeOf(d),d,Buffer.from('test-only'),'2099-01-01T00:00:00Z');return {db,a:scopeOf(a),b:scopeOf(b)};}
test('assinatura vincula empresa e corpo; rejeita alteração, expiração e nonce inválido',()=>{
 const secret=randomBytes(32).toString('base64'),timestamp=String(Date.now()),nonce=randomUUID(),body=JSON.stringify(config());
 const headers={'x-mut-timestamp':timestamp,'x-mut-nonce':nonce,'x-mut-signature':signature(secret,timestamp,nonce,body)};
 assert.equal(verify(secret,headers,body),nonce);assert.throws(()=>verify(secret,headers,JSON.stringify(config(companyB))));assert.throws(()=>verify(secret,headers,body,Number(timestamp)+60001));
});
test('nonce persistente não pode ser reutilizado',()=>{const {db}=setup();const n=randomUUID();db.nonce(n,Date.now());assert.throws(()=>db.nonce(n,Date.now()));db.db.close();});
test('certificado e XML criptografados não podem ser abertos por outra empresa',()=>{const key=randomBytes(32),data=encrypt(key,Buffer.from('fixture'),'a');assert.equal(decrypt(key,data,'a').toString(),'fixture');assert.throws(()=>decrypt(key,data,'b'));});
test('uma empresa nunca recebe nem confirma documentos da outra',()=>{
 const {db,a,b}=setup();db.finish(a,{nsu:'1',nextAt:0,documents:[{nsu:'1',kind:'nfe',accessKey:'1'.repeat(44),xml:'<nfeProc/>'}]});assert.equal(db.pending(b).length,0);db.ack(b,['1']);assert.equal(db.pending(a).length,1);db.ack(a,['1']);assert.equal(db.pending(a).length,0);db.db.close();
});
test('consultas simultâneas do mesmo CNPJ compartilham trava e empresas distintas não se bloqueiam',()=>{const {db,a,b}=setup(),now=Date.now();assert.equal(db.acquire(a,now),true);assert.equal(db.acquire(a,now),false);assert.equal(db.acquire(b,now),true);db.db.close();});
test('mesmo CNPJ e ambiente não pode ter dois cursores em empresas distintas',()=>{const {db}=setup();assert.throws(()=>{const d=config(companyB);db.save(scopeOf(d),d,Buffer.from('test'),'2099-01-01');});db.db.close();});
test('sem documentos e consumo indevido aguardam uma hora sem retroceder o NSU',()=>{
 const now=1000000000000;assert.equal(readDistribution(response('137','10','10'),'10',now).nextAt,now+HOUR);const blocked=readDistribution(response('656','',''),'10',now);assert.equal(blocked.nsu,'10');assert.equal(blocked.nextAt,now+HOUR);assert.throws(()=>readDistribution(response('138','9','20'),'10',now));
});
test('remoção do A1 preserva o cursor e o intervalo para não repetir consultas antigas',()=>{const {db,a}=setup();db.finish(a,{nsu:'42',nextAt:Date.now()+HOUR,documents:[]});db.remove(a);assert.equal(db.status(a).registered,false);const d=config();db.save(a,d,Buffer.from('new fixture'),'2099-01-01');assert.equal(db.status(a).nsu,'42');assert.equal(db.acquire(a,Date.now()),false);db.db.close();});
test('decodifica nota e resumo sem transformar resumo em nota completa',()=>{
 const note='<nfeProc><NFe><infNFe Id="NFe'+'1'.repeat(44)+'"/></NFe></nfeProc>',summary='<resNFe><chNFe>'+'2'.repeat(44)+'</chNFe></resNFe>';
 const docs=[note,summary].map((xml,i)=>`<docZip NSU="${i+1}" schema="fixture">${gzipSync(xml).toString('base64')}</docZip>`).join('');
 const r=readDistribution(response('138','2','3',docs),'0');assert.deepEqual(r.documents.map(d=>d.kind),['nfe','resumo']);assert.equal(r.documents[0].xml,note);
});
test('rejeita XML com entidades externas e dados injetados no pedido',()=>{assert.throws(()=>parseXml('<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>'));assert.throws(()=>envelope({...config(),uf:'35</uf>'},'0'));assert.match(envelope(config(),'7'),/<ultNSU>000000000000007<\/ultNSU>/);});
test('arquivo que não é um A1 é recusado antes de persistir',()=>assert.throws(()=>validateCertificate(Buffer.from('invalid'),'fixture','12345678000199')));
test('remoção do A1 não apaga notas já recebidas',()=>{const {db,a}=setup();db.finish(a,{nsu:'5',nextAt:Date.now()+HOUR,documents:[{nsu:'5',kind:'evento',accessKey:null,xml:'<x/>'}]});db.remove(a);assert.equal(db.db.prepare('SELECT count(*) n FROM docs WHERE scope=?').get(a).n,1);db.db.close();});
