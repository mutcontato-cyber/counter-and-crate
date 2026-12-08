import { createCipheriv, createDecipheriv, createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { request } from 'node:https';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import forge from 'node-forge';

export const HOUR = 3600000;
export const UUID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
export function signature(secret, timestamp, nonce, body) {
  return createHmac('sha256', secret).update(`${timestamp}.${nonce}.${body}`).digest('hex');
}
export function verify(secret, headers, body, now = Date.now()) {
  const timestamp = headers['x-mut-timestamp'], nonce = headers['x-mut-nonce'], supplied = headers['x-mut-signature'];
  if (!/^\d{13}$/.test(timestamp ?? '') || !UUID.test(nonce ?? '') || Math.abs(now - Number(timestamp)) > 60000 || !/^[a-f\d]{64}$/.test(supplied ?? '')) throw new Error('Acesso não autorizado');
  if (!timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(signature(secret, timestamp, nonce, body), 'hex'))) throw new Error('Acesso não autorizado');
  return nonce;
}
export function encrypt(key, value, scope) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(scope));
  return Buffer.concat([iv, cipher.update(value), cipher.final(), cipher.getAuthTag()]);
}
export function decrypt(key, value, scope) {
  const b = Buffer.from(value), cipher = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
  cipher.setAAD(Buffer.from(scope)); cipher.setAuthTag(b.subarray(-16));
  return Buffer.concat([cipher.update(b.subarray(12, -16)), cipher.final()]);
}
export function scopeOf(data) {
  if (!UUID.test(data.companyId ?? '') || !/^\d{14}$/.test(data.cnpj ?? '') || !['producao','teste'].includes(data.environment)) throw new Error('Empresa ou ambiente inválido');
  return `${data.companyId}:${data.cnpj}:${data.environment}`;
}
export function parseXml(xml) {
  if (typeof xml !== 'string' || Buffer.byteLength(xml) > 6000000 || /<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true) throw new Error('XML fiscal inválido');
  return new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, parseTagValue: false, trimValues: true }).parse(xml);
}
function collectStrings(node) {
  if (typeof node.value === 'string') return [node.value];
  return Array.isArray(node.value) ? node.value.flatMap(collectStrings) : [];
}
function findCnpj(node) {
  if (!Array.isArray(node.value)) return null;
  if (node.value.some(n => n.type === forge.asn1.Type.OID && forge.asn1.derToOid(n.value) === '2.16.76.1.3.3')) {
    return node.value.filter(n => n.type !== forge.asn1.Type.OID).flatMap(collectStrings).find(s => /^\d{14}$/.test(s)) ?? null;
  }
  return node.value.map(findCnpj).find(Boolean) ?? null;
}
export function validateCertificate(pfx, password, cnpj, now = Date.now()) {
  if (pfx.length > 65536 || !pfx.length || typeof password !== 'string' || password.length > 256) throw new Error('Certificado ou senha inválidos');
  let p12;
  try { p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(pfx.toString('binary')), false, password); }
  catch { throw new Error('Não foi possível abrir o A1. Confira o arquivo e a senha'); }
  const certs = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
  const keys = [forge.pki.oids.pkcs8ShroudedKeyBag, forge.pki.oids.keyBag].flatMap(bagType => p12.getBags({ bagType })[bagType] ?? []).map(b => b.key).filter(Boolean);
  const cert = certs.map(b => b.cert).find(c => c && keys.some(k => k.n?.compareTo(c.publicKey.n) === 0));
  if (!cert) throw new Error('A1 sem certificado e chave privada compatíveis');
  const san = cert.getExtension('subjectAltName');
  let owner = null;
  try { owner = san && findCnpj(forge.asn1.fromDer(san.value)); } catch { /* Fail closed. */ }
  if (!owner || owner !== cnpj) throw new Error('O CNPJ do A1 deve ser o mesmo da empresa');
  if (+cert.validity.notBefore > now || +cert.validity.notAfter <= now) throw new Error('Certificado fora do período de validade');
  return { validUntil: cert.validity.notAfter.toISOString() };
}
export function envelope({ cnpj, uf, environment }, nsu) {
  if (!/^\d{14}$/.test(cnpj) || !/^(11|12|13|14|15|16|17|21|22|23|24|25|26|27|28|29|31|32|33|35|41|42|43|50|51|52|53)$/.test(uf) || !/^\d{1,15}$/.test(nsu)) throw new Error('Dados fiscais inválidos');
  return `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDistDFeInteresse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDadosMsg><distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>${environment === 'producao' ? 1 : 2}</tpAmb><cUFAutor>${uf}</cUFAutor><CNPJ>${cnpj}</CNPJ><distNSU><ultNSU>${nsu.padStart(15,'0')}</ultNSU></distNSU></distDFeInt></nfeDadosMsg></nfeDistDFeInteresse></soap12:Body></soap12:Envelope>`;
}
export function readDistribution(xml, previous, now = Date.now()) {
  const tree = parseXml(xml);
  function find(node) { if (!node || typeof node !== 'object') return null; if (node.retDistDFeInt) return node.retDistDFeInt; return Object.values(node).map(find).find(Boolean); }
  const r = find(tree);
  if (!r || !['137','138','656'].includes(r.cStat)) throw new Error('SEFAZ não autorizou a consulta. Confira certificado e cadastro fiscal');
  if (r.cStat === '656') return { code: '656', nsu: previous, nextAt: now + HOUR, documents: [] };
  if (!/^\d{1,15}$/.test(r.ultNSU ?? '') || !/^\d{1,15}$/.test(r.maxNSU ?? '') || BigInt(r.ultNSU) < BigInt(previous) || BigInt(r.ultNSU) > BigInt(r.maxNSU)) throw new Error('Sequência fiscal inválida');
  const zip = r.loteDistDFeInt?.docZip;
  const items = zip ? (Array.isArray(zip) ? zip : [zip]) : [];
  if (items.length > 50) throw new Error('Lote fiscal acima do limite');
  let decodedBytes = 0;
  const documents = items.map(d => {
    if (!/^\d{1,15}$/.test(d['@_NSU'] ?? '') || BigInt(d['@_NSU']) > BigInt(r.ultNSU) || typeof d['#text'] !== 'string' || d['#text'].length > 4000000) throw new Error('Documento fiscal inválido');
    const text = gunzipSync(Buffer.from(d['#text'], 'base64'), { maxOutputLength: 3000000 }).toString('utf8');
    decodedBytes += Buffer.byteLength(text);
    if (decodedBytes > 12000000) throw new Error('Lote fiscal acima do limite de memória');
    const parsed = parseXml(text), invoice = parsed.nfeProc;
    const key = invoice?.NFe?.infNFe?.['@_Id']?.replace(/^NFe/, '') ?? parsed.resNFe?.chNFe ?? null;
    if (key !== null && !/^\d{44}$/.test(key)) throw new Error('Chave fiscal inválida');
    return { nsu: d['@_NSU'], kind: invoice ? 'nfe' : parsed.resNFe ? 'resumo' : 'evento', accessKey: key, xml: text };
  });
  const exhausted = r.cStat === '137' || BigInt(r.ultNSU) === BigInt(r.maxNSU);
  return { code: r.cStat, nsu: r.ultNSU, nextAt: exhausted ? now + HOUR : now, documents };
}
export function sefazRequest(config, pfx, password, nsu) {
  const host = config.environment === 'producao' ? 'www1.nfe.fazenda.gov.br' : 'hom.nfe.fazenda.gov.br';
  const body = envelope(config, nsu);
  return new Promise((resolve, reject) => {
    const req = request({ hostname: host, path: '/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx', method: 'POST', pfx, passphrase: password, minVersion: 'TLSv1.2', rejectUnauthorized: true, headers: { 'Content-Type': 'application/soap+xml; charset=utf-8; action="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe/nfeDistDFeInteresse"', 'Content-Length': Buffer.byteLength(body) } }, res => {
      let size = 0; const chunks = [];
      res.on('data', c => { size += c.length; if (size > 6000000) req.destroy(new Error('Resposta fiscal acima do limite')); else chunks.push(c); });
      res.on('error', () => reject(new Error('Falha ao receber resposta fiscal')));
      res.on('end', () => res.statusCode === 200 ? resolve(Buffer.concat(chunks).toString('utf8')) : reject(new Error('SEFAZ indisponível ou certificado recusado')));
    });
    const timer = setTimeout(() => req.destroy(new Error('Tempo de consulta excedido')), 45000);
    req.on('close', () => clearTimeout(timer)); req.on('error', () => reject(new Error('Falha na conexão segura com a SEFAZ'))); req.end(body);
  });
}
