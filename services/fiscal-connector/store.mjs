import { DatabaseSync } from 'node:sqlite';
import { encrypt, decrypt, HOUR } from './core.mjs';
export class Store {
  constructor(path, key) {
    this.key = key; this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS tenants(scope TEXT PRIMARY KEY,company TEXT NOT NULL,cnpj TEXT NOT NULL,env TEXT NOT NULL,uf TEXT NOT NULL,certificate BLOB NOT NULL,password BLOB NOT NULL,valid_until TEXT NOT NULL,nsu TEXT NOT NULL DEFAULT '0',next_at INTEGER NOT NULL DEFAULT 0,lease_until INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1);
      CREATE UNIQUE INDEX IF NOT EXISTS one_cnpj_environment ON tenants(cnpj,env);
      CREATE TABLE IF NOT EXISTS docs(scope TEXT NOT NULL,nsu TEXT NOT NULL,kind TEXT NOT NULL,access_key TEXT,content BLOB NOT NULL,acked INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(scope,nsu));
      CREATE TABLE IF NOT EXISTS nonces(nonce TEXT PRIMARY KEY,expires INTEGER NOT NULL);`);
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
  status(scope) { const t=this.get(scope); if(!t||!t.enabled)return { registered:false }; return {registered:true,validUntil:t.valid_until,nextAt:t.next_at,nsu:t.nsu,summaries:Number(this.db.prepare("SELECT count(*) n FROM docs WHERE scope=? AND kind='resumo'").get(scope).n),pending:Number(this.db.prepare("SELECT count(*) n FROM docs WHERE scope=? AND kind='nfe' AND acked=0").get(scope).n)}; }
  ack(scope, nsus) { for(const nsu of nsus)this.db.prepare("UPDATE docs SET acked=1 WHERE scope=? AND nsu=? AND kind='nfe'").run(scope,nsu); }
  remove(scope) { if(this.get(scope)?.lease_until>Date.now()) throw new Error('Consulta em andamento'); this.db.exec('BEGIN IMMEDIATE'); try {this.db.prepare('DELETE FROM docs WHERE scope=?').run(scope);this.db.prepare("UPDATE tenants SET certificate=x'',password=x'',enabled=0,next_at=max(next_at,?) WHERE scope=?").run(Date.now()+HOUR,scope);this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;} }
}
