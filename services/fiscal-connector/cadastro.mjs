import { request } from 'node:https';
import { readFileSync } from 'node:fs';
import { rootCertificates } from 'node:tls';
// SEFAZ-GO uses an ICP-Brasil chain that public CA stores omit; trust only that root in addition to the defaults.
const CA = [...rootCertificates, readFileSync(new URL('./icp-brasil-v10.pem', import.meta.url), 'utf8')];
import { parseXml, validateCertificate } from './core.mjs';
const UF = { '52': ['GO', 'nfe.sefaz.go.gov.br', 'homolog.sefaz.go.gov.br', '/nfe/services/CadConsultaCadastro4'] };
const WS = 'http://www.portalfiscal.inf.br/nfe/wsdl/CadConsultaCadastro4';
const cache = new Map();
export function cadastroEnvelope(sigla, cnpj) {
  if (!/^[A-Z]{2}$/.test(sigla) || !/^\d{14}$/.test(cnpj)) throw new Error('Dados fiscais inválidos');
  return `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="${WS}"><ConsCad xmlns="http://www.portalfiscal.inf.br/nfe" versao="2.00"><infCons><xServ>CONS-CAD</xServ><UF>${sigla}</UF><CNPJ>${cnpj}</CNPJ></infCons></ConsCad></nfeDadosMsg></soap12:Body></soap12:Envelope>`;
}
const list = v => v == null ? [] : Array.isArray(v) ? v : [v];
const txt = v => v == null ? null : typeof v === 'object' ? String(v['#text'] ?? '') || null : String(v);
export function readCadastro(xml) {
  const find = (n, k) => { if (!n || typeof n !== 'object') return null; if (k in n) return n[k]; for (const v of Object.values(n)) { const r = find(v, k); if (r) return r; } return null; };
  const inf = find(parseXml(xml), 'retConsCad')?.infCons;
  if (!inf) throw new Error('SEFAZ: resposta de cadastro inválida');
  return { cStat: txt(inf.cStat), motivo: txt(inf.xMotivo), registros: list(inf.infCad).map(c => ({
    ie: txt(c.IE), uf: txt(c.UF), situacao: txt(c.cSit), credNFe: txt(c.indCredNFe), credCTe: txt(c.indCredCTe),
    nome: txt(c.xNome), fantasia: txt(c.xFant), regime: txt(c.xRegApur), cnae: txt(c.CNAE), inicio: txt(c.dIniAtiv),
    ultimaSituacao: txt(c.dUltSit), endereco: c.ender ? { logradouro: txt(c.ender.xLgr), numero: txt(c.ender.nro), complemento: txt(c.ender.xCpl), bairro: txt(c.ender.xBairro), codigoMunicipio: txt(c.ender.cMun), municipio: txt(c.ender.xMun), cep: txt(c.ender.CEP) } : null, baixa: txt(c.dBaixa), ieUnica: txt(c.IEUnica), ieAtual: txt(c.IEAtual) })) };
}
function post(host, path, pfx, password, body) {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: host, path, method: 'POST', pfx, passphrase: password, minVersion: 'TLSv1.2', rejectUnauthorized: true, ca: CA, headers: { 'Content-Type': `application/soap+xml; charset=utf-8; action="${WS}/consultaCadastro"`, 'Content-Length': Buffer.byteLength(body) } }, res => {
      let size = 0; const chunks = [];
      res.on('data', c => { size += c.length; if (size > 500000) req.destroy(); else chunks.push(c); });
      res.on('error', () => reject(new Error('SEFAZ: falha ao receber o cadastro')));
      res.on('end', () => res.statusCode === 200 ? resolve(Buffer.concat(chunks).toString('utf8')) : reject(new Error('SEFAZ: consulta de cadastro indisponível ou certificado recusado')));
    });
    const timer = setTimeout(() => req.destroy(), 30000);
    req.on('close', () => clearTimeout(timer)); req.on('error', () => reject(new Error('SEFAZ: não foi possível consultar o cadastro'))); req.end(body);
  });
}
export async function consultCadastro(store, scope, force = false) {
  const t = store.get(scope); if (!t?.enabled) throw new Error('Cadastre o certificado A1');
  const ws = UF[t.uf]; if (!ws) return { supported: false, uf: t.uf };
  const hit = cache.get(scope); if (!force && hit && hit.expires > Date.now()) return hit.value;
  const { pfx, password } = store.credentials(scope); validateCertificate(pfx, password, t.cnpj);
  const host = t.env === 'producao' ? ws[1] : ws[2];
  const value = { supported: true, uf: ws[0], checkedAt: new Date().toISOString(), ...readCadastro(await post(host, ws[3], pfx, password, cadastroEnvelope(ws[0], t.cnpj))) };
  cache.set(scope, { value, expires: Date.now() + 25 * 60000 }); return value;
}
