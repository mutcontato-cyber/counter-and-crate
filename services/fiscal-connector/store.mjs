import { DatabaseSync } from 'node:sqlite';
import { encrypt, decrypt, HOUR, parseXml } from './core.mjs';
export class Store {
  constructor(path, key) {
    this.key = key; this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS tenants(scope TEXT PRIMARY KEY,company TEXT NOT NULL,cnpj TEXT NOT NULL,env TEXT NOT NULL,uf TEXT NOT NULL,certificate BLOB NOT NULL,password BLOB NOT NULL,valid_until TEXT NOT NULL,nsu TEXT NOT NULL DEFAULT '0',next_at INTEGER NOT NULL DEFAULT 0,lease_until INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1);
      CREATE UNIQUE INDEX IF NOT EXISTS one_cnpj_environment ON tenants(cnpj,env);
      CREATE TABLE IF NOT EXISTS docs(scope TEXT NOT NULL,nsu TEXT NOT NULL,kind TEXT NOT NULL,access_key TEXT,content BLOB NOT NULL,acked INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(scope,nsu));
      CREATE TABLE IF NOT EXISTS nonces(nonce TEXT PRIMARY KEY,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS science(scope TEXT NOT NULL,access_key TEXT NOT NULL,actor TEXT NOT NULL,approval TEXT NOT NULL,approved_at INTEGER NOT NULL,state TEXT NOT NULL,code TEXT,protocol TEXT,PRIMARY KEY(scope,access_key));
      CREATE TABLE IF NOT EXISTS science_attempts(approval TEXT PRIMARY KEY,scope TEXT NOT NULL,access_key TEXT NOT NULL,actor TEXT NOT NULL,approved_at INTEGER NOT NULL,state TEXT NOT NULL,code TEXT,protocol TEXT,request BLOB,receipt BLOB);
      CREATE TABLE IF NOT EXISTS recipient_attempts(approval TEXT PRIMARY KEY,scope TEXT NOT NULL,access_key TEXT NOT NULL,event_type TEXT NOT NULL,actor TEXT NOT NULL,approved_at INTEGER NOT NULL,state TEXT NOT NULL,code TEXT,protocol TEXT,justification BLOB,request BLOB,receipt BLOB);
      CREATE INDEX IF NOT EXISTS recipient_history ON recipient_attempts(scope,access_key,approved_at);
      CREATE TABLE IF NOT EXISTS nfce_csc(scope TEXT PRIMARY KEY,csc_id TEXT NOT NULL,csc BLOB NOT NULL,updated_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS nfce_seq(scope TEXT PRIMARY KEY,next INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS nfce_docs(scope TEXT NOT NULL,sale_ref TEXT NOT NULL,number INTEGER NOT NULL,access_key TEXT NOT NULL,total TEXT NOT NULL,qr TEXT NOT NULL,state TEXT NOT NULL,code TEXT,message TEXT,protocol TEXT,request BLOB,proc BLOB,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(scope,sale_ref));
      CREATE INDEX IF NOT EXISTS docs_key ON docs(scope,access_key,kind);`);
  }
  nonce(nonce, now) { this.db.prepare('DELETE FROM nonces WHERE expires < ?').run(now); try { this.db.prepare('INSERT INTO nonces VALUES (?,?)').run(nonce, now + 120000); } catch { throw new Error('Solicitação já utilizada'); } }
  get(scope) { return this.db.prepare('SELECT * FROM tenants WHERE scope=?').get(scope); }
  save(scope, data, pfx, validUntil) {
    const old = this.get(scope);
    if (old?.lease_until > Date.now()) throw new Error('Aguarde a consulta em andamento antes de trocar o certificado');
    this.db.prepare(`INSERT INTO tenants(scope,company,cnpj,env,uf,certificate,password,valid_until) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(scope) DO UPDATE SET uf=excluded.uf,certificate=excluded.certificate,password=excluded.password,valid_until=excluded.valid_until,enabled=1`).run(scope,data.companyId,data.cnpj,data.environment,data.uf,encrypt(this.key,pfx,scope),encrypt(this.key,Buffer.from(data.password),scope),validUntil);
  }
  credentials(scope) { const t=this.get(scope); if (!t || !t.enabled) throw new Error('Cadastre o certificado A1'); return { pfx: decrypt(this.key,t.certificate,scope),password: decrypt(this.key,t.password,scope).toString() }; }
  acquire(scope, now) { return this.db.prepare('UPDATE tenants SET lease_until=? WHERE scope=? AND enabled=1 AND lease_until<=? AND next_at<=?').run(now+120000,scope,now,now).changes === 1; }
  acquireEvent(scope, now) { return this.db.prepare('UPDATE tenants SET lease_until=? WHERE scope=? AND enabled=1 AND lease_until<=?').run(now+120000,scope,now).changes === 1; }
  releaseEvent(scope) { this.db.prepare('UPDATE tenants SET lease_until=0 WHERE scope=?').run(scope); }
  science(scope,key) { return this.db.prepare('SELECT state,code,protocol,actor,approved_at FROM science WHERE scope=? AND access_key=?').get(scope,key); }
  scienceRequest(scope,key) { const row=this.db.prepare('SELECT a.request FROM science s JOIN science_attempts a ON a.approval=s.approval AND a.scope=s.scope WHERE s.scope=? AND s.access_key=?').get(scope,key);return row?.request?decrypt(this.key,row.request,scope).toString():null; }
  summary(scope,key) { const d=this.db.prepare("SELECT content FROM docs WHERE scope=? AND access_key=? AND kind='resumo' ORDER BY length(nsu) DESC,nsu DESC LIMIT 1").get(scope,key);return d?parseXml(decrypt(this.key,d.content,scope).toString()).resNFe:null; }
  fullInvoice(scope,key) { const d=this.db.prepare("SELECT content FROM docs WHERE scope=? AND access_key=? AND kind='nfe' ORDER BY length(nsu) DESC,nsu DESC LIMIT 1").get(scope,key);return d?parseXml(decrypt(this.key,d.content,scope).toString()).nfeProc:null; }
  recipientHistory(scope,key) { return this.db.prepare('SELECT approval,event_type,actor,approved_at,state,code,protocol,justification FROM recipient_attempts WHERE scope=? AND access_key=? ORDER BY approved_at DESC, rowid DESC').all(scope,key).map(r=>({eventType:r.event_type,state:r.state,code:r.code??undefined,protocol:r.protocol??undefined,approvedAt:r.approved_at,justification:r.justification?decrypt(this.key,r.justification,scope).toString():''})); }
  approveRecipient(scope,key,eventType,reason,actor,approval,now) { this.db.prepare("INSERT INTO recipient_attempts(approval,scope,access_key,event_type,actor,approved_at,state,justification) VALUES (?,?,?,?,?,?,'sending',?)").run(approval,scope,key,eventType,actor,now,encrypt(this.key,Buffer.from(reason),scope)); }
  saveRecipientRequest(scope,approval,xml) { this.db.prepare('UPDATE recipient_attempts SET request=? WHERE scope=? AND approval=?').run(encrypt(this.key,Buffer.from(xml),scope),scope,approval); }
  finishRecipient(scope,approval,result,xml) { this.db.prepare('UPDATE recipient_attempts SET state=?,code=?,protocol=?,receipt=? WHERE scope=? AND approval=?').run(result.state,result.code??null,result.protocol??null,xml?encrypt(this.key,Buffer.from(xml),scope):null,scope,approval); }
  summaries(scope,cursor='0') {
    if(!/^\d{1,15}$/.test(cursor))throw new Error('Sequência fiscal inválida');
    const rows=this.db.prepare("SELECT d.nsu,d.access_key FROM docs d WHERE d.scope=? AND d.kind='resumo' AND (length(d.nsu)>length(?) OR (length(d.nsu)=length(?) AND d.nsu>?)) AND NOT EXISTS(SELECT 1 FROM docs n WHERE n.scope=d.scope AND n.access_key=d.access_key AND (n.kind='nfe' OR (n.kind='resumo' AND (length(n.nsu)>length(d.nsu) OR (length(n.nsu)=length(d.nsu) AND n.nsu>d.nsu))))) ORDER BY length(d.nsu),d.nsu LIMIT 21").all(scope,cursor,cursor,cursor);
    const summaryRows=rows.slice(0,20).map(d=>{const r=this.summary(scope,d.access_key);const event=this.science(scope,d.access_key);return {accessKey:d.access_key,issuer:String(r?.xNome??''),issuerCnpj:String(r?.CNPJ??r?.CPF??''),issuedAt:String(r?.dhEmi??''),amount:String(r?.vNF??''),invoiceStatus:String(r?.cSitNFe??''),...(event?{science:{state:event.state,...(event.code?{code:event.code}:{}),...(event.protocol?{protocol:event.protocol}:{}),approvedAt:event.approved_at}}:{})};});
    return {summaryRows,...(rows.length>20?{nextCursor:rows[19].nsu}:{})};
  }
  approveScience(scope,key,actor,approval,now) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare("INSERT INTO science_attempts(approval,scope,access_key,actor,approved_at,state) VALUES (?,?,?,?,?,'sending')").run(approval,scope,key,actor,now);
      this.db.prepare("INSERT INTO science(scope,access_key,actor,approval,approved_at,state) VALUES (?,?,?,?,?,'sending') ON CONFLICT(scope,access_key) DO UPDATE SET actor=excluded.actor,approval=excluded.approval,approved_at=excluded.approved_at,state='sending',code=NULL,protocol=NULL").run(scope,key,actor,approval,now);
      this.db.exec('COMMIT');
    }catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  saveScienceRequest(scope,approval,xml) { this.db.prepare('UPDATE science_attempts SET request=? WHERE approval=? AND scope=?').run(encrypt(this.key,Buffer.from(xml),scope),approval,scope); }
  finishScience(scope,key,approval,result,xml) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('UPDATE science SET state=?,code=?,protocol=? WHERE scope=? AND access_key=? AND approval=?').run(result.state,result.code??null,result.protocol??null,scope,key,approval);
      this.db.prepare('UPDATE science_attempts SET state=?,code=?,protocol=?,receipt=? WHERE approval=? AND scope=? AND access_key=?').run(result.state,result.code??null,result.protocol??null,xml?encrypt(this.key,Buffer.from(xml),scope):null,approval,scope,key);
      this.db.exec('COMMIT');
    }catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  finish(scope,result) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const d of result.documents) this.db.prepare('INSERT OR IGNORE INTO docs(scope,nsu,kind,access_key,content) VALUES (?,?,?,?,?)').run(scope,d.nsu,d.kind,d.accessKey,encrypt(this.key,Buffer.from(d.xml),scope));
      this.db.prepare('UPDATE tenants SET nsu=?,next_at=?,lease_until=0 WHERE scope=?').run(result.nsu,result.nextAt,scope); this.db.exec('COMMIT');
    } catch(e) { this.db.exec('ROLLBACK'); throw e; }
  }
  fail(scope,now) { this.db.prepare('UPDATE tenants SET next_at=?,lease_until=0 WHERE scope=?').run(now+HOUR,scope); }
  pending(scope) { const rows=this.db.prepare("SELECT nsu,access_key,content FROM docs WHERE scope=? AND kind='nfe' AND acked=0 ORDER BY length(nsu),nsu LIMIT 10").iterate(scope);const result=[];let total=0;for(const d of rows){total+=d.content.length;if(total>4000000)break;result.push({nsu:d.nsu,accessKey:d.access_key,xml:decrypt(this.key,d.content,scope).toString()});}return result; }
  ready(after,now){return this.db.prepare("SELECT scope FROM tenants WHERE enabled=1 AND next_at<=? AND lease_until<=? AND scope>? ORDER BY scope LIMIT 20").all(now,now,after);}
  saveCsc(scope,id,csc) { if(!this.get(scope)?.enabled)throw new Error('Cadastre o certificado A1 antes do CSC'); this.db.prepare('INSERT INTO nfce_csc VALUES (?,?,?,?) ON CONFLICT(scope) DO UPDATE SET csc_id=excluded.csc_id,csc=excluded.csc,updated_at=excluded.updated_at').run(scope,id,encrypt(this.key,Buffer.from(csc),scope),Date.now()); }
  csc(scope) { const r=this.db.prepare('SELECT csc_id,csc FROM nfce_csc WHERE scope=?').get(scope); return r?{cscId:r.csc_id,csc:decrypt(this.key,r.csc,scope).toString()}:null; }
  nextNfceNumber(scope) { this.db.prepare('INSERT INTO nfce_seq VALUES (?,1) ON CONFLICT(scope) DO NOTHING').run(scope); return Number(this.db.prepare('UPDATE nfce_seq SET next=next+1 WHERE scope=? RETURNING next-1 n').get(scope).n); }
  startNfce(scope,ref,b) { const now=Date.now(); this.db.prepare("INSERT INTO nfce_docs(scope,sale_ref,number,access_key,total,qr,state,request,created_at,updated_at) VALUES (?,?,?,?,?,?,'sending',?,?,?) ON CONFLICT(scope,sale_ref) DO UPDATE SET access_key=excluded.access_key,total=excluded.total,qr=excluded.qr,state='sending',code=NULL,message=NULL,request=excluded.request,updated_at=excluded.updated_at WHERE nfce_docs.state='rejected'").run(scope,ref,b.number,b.key,b.total,b.qrCode,encrypt(this.key,Buffer.from(b.xml),scope),now,now); }
  finishNfce(scope,ref,r,proc=null) { this.db.prepare('UPDATE nfce_docs SET state=?,code=?,message=?,protocol=?,proc=?,updated_at=? WHERE scope=? AND sale_ref=?').run(r.state,r.code??null,r.message??null,r.protocol??null,proc?encrypt(this.key,Buffer.from(proc),scope):null,Date.now(),scope,ref); }
  nfce(scope,ref) { const r=this.db.prepare('SELECT number,access_key,total,qr,state,code,message,protocol,proc FROM nfce_docs WHERE scope=? AND sale_ref=?').get(scope,ref); return r?{number:r.number,accessKey:r.access_key,total:r.total,qrCode:r.qr,state:r.state,code:r.code,message:r.message,protocol:r.protocol,...(r.proc?{xml:decrypt(this.key,r.proc,scope).toString()}:{})}:null; }
  nfceHomologated(scope) { return !!this.db.prepare("SELECT 1 FROM nfce_docs WHERE scope=? AND state='authorized' LIMIT 1").get(scope); }
  cscInfo(scope) { const r=this.db.prepare('SELECT csc_id,updated_at FROM nfce_csc WHERE scope=?').get(scope); return r?{cscId:r.csc_id,cscUpdatedAt:r.updated_at}:{}; }
  status(scope) { const t=this.get(scope); if(!t||!t.enabled)return { registered:false }; return {registered:true,...this.cscInfo(scope),validUntil:t.valid_until,nextAt:t.next_at,nsu:t.nsu,summaries:Number(this.db.prepare("SELECT count(*) n FROM docs d WHERE d.scope=? AND d.kind='resumo' AND NOT EXISTS(SELECT 1 FROM docs n WHERE n.scope=d.scope AND n.access_key=d.access_key AND (n.kind='nfe' OR (n.kind='resumo' AND (length(n.nsu)>length(d.nsu) OR (length(n.nsu)=length(d.nsu) AND n.nsu>d.nsu)))))").get(scope).n),pending:Number(this.db.prepare("SELECT count(*) n FROM docs WHERE scope=? AND kind='nfe' AND acked=0").get(scope).n)}; }
  ack(scope, nsus) { for(const nsu of nsus)this.db.prepare("UPDATE docs SET acked=1 WHERE scope=? AND nsu=? AND kind='nfe'").run(scope,nsu); }
  remove(scope) { if(this.get(scope)?.lease_until>Date.now()) throw new Error('Consulta em andamento'); this.db.exec('BEGIN IMMEDIATE'); try {/* Keep received documents: the NSU is never rewound, so deleting them would lose invoices for good. */this.db.prepare("UPDATE tenants SET certificate=x'',password=x'',enabled=0,next_at=max(next_at,?) WHERE scope=?").run(Date.now()+HOUR,scope);this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;} }
}
