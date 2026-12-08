import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { signature,validateCertificate } from '../core.mjs';
import { fixture } from './certificate-fixture.mjs';
test('validação do A1 exige CNPJ correspondente, senha correta e validade vigente',()=>{
 const pfx=fixture();assert.ok(validateCertificate(pfx,'fixture-only','12345678000199').validUntil);assert.throws(()=>validateCertificate(pfx,'wrong','12345678000199'));assert.throws(()=>validateCertificate(pfx,'fixture-only','98765432000188'));assert.throws(()=>validateCertificate(fixture('12345678000199',true),'fixture-only','12345678000199'));
});
test('serviço HTTP real recusa acesso sem assinatura, salva A1 e isola empresas',async()=>{
 const temp=mkdtempSync(join(tmpdir(),'fiscal-test-')),secret=randomBytes(32).toString('hex');const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,DATA_DIR:temp,PORT:String(port),AUTOMATIC_SYNC:'false',FISCAL_CONNECTOR_SECRET:secret,FISCAL_ENCRYPTION_KEY:randomBytes(32).toString('hex')},stdio:'ignore'});
 const base=`http://127.0.0.1:${port}`;
 try {
  let ready=false;for(let i=0;i<100;i++){try{ready=(await fetch(base+'/health')).ok;if(ready)break;}catch{}await new Promise(r=>setTimeout(r,30));}assert.equal(ready,true);
  const denied=await fetch(base+'/v1/command',{method:'POST',body:'{}'});assert.equal(denied.status,401);
  const company={companyId:'11111111-1111-4111-8111-111111111111',cnpj:'12345678000199',environment:'producao'};
  async function call(input){const body=JSON.stringify(input),timestamp=String(Date.now()),nonce=randomUUID();const res=await fetch(base+'/v1/command',{method:'POST',headers:{'x-mut-timestamp':timestamp,'x-mut-nonce':nonce,'x-mut-signature':signature(secret,timestamp,nonce,body),'Content-Type':'application/json'},body});return {status:res.status,data:await res.json()};}
  const saved=await call({...company,action:'certificate',pfx:fixture().toString('base64'),password:'fixture-only',uf:'35'});assert.equal(saved.status,200);assert.equal(saved.data.registered,true);assert.equal('certificate' in saved.data,false);assert.equal('password' in saved.data,false);
  const other=await call({...company,companyId:'22222222-2222-4222-8222-222222222222',action:'status'});assert.equal(other.data.registered,false);
  const pending=await call({...company,action:'pending'});assert.deepEqual(pending.data.documents,[]);
 }finally{const exited=once(child,'exit');child.kill('SIGTERM');await exited;rmSync(temp,{recursive:true,force:true});}
});
