import { request } from 'node:https';
import { readFileSync } from 'node:fs';
import { rootCertificates } from 'node:tls';
import { createHash, randomInt } from 'node:crypto';
import { SignedXml } from 'xml-crypto';
import forge from 'node-forge';
import { parseXml, validateCertificate, scopeOf, UUID } from './core.mjs';
import { consultCadastro } from './cadastro.mjs';

const CA = [...rootCertificates, readFileSync(new URL('./icp-brasil-v10.pem', import.meta.url), 'utf8')];
const NFE = 'http://www.portalfiscal.inf.br/nfe', WS = NFE + '/wsdl/NFeAutorizacao4';
const C14N = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315', DS = 'http://www.w3.org/2000/09/xmldsig#';
// Official GO endpoints (SEFAZ-GO) and QR-Code URLs (Informe Técnico 2025.003).
const GO = { producao: { host: 'nfe.sefaz.go.gov.br', qr: 'https://nfeweb.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe' }, teste: { host: 'homolog.sefaz.go.gov.br', qr: 'https://nfewebhomolog.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe' } };
export const HOMOLOG_TEXT = 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL';
const PAY = new Set(['01','02','03','04','05','10','11','12','13','15','16','17','18','19','90','99']);
const esc = v => String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const clean = (v, max) => { const s = String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7E]/g,'').replace(/\s+/g,' ').trim().slice(0, max); return s; };
const money = c => (c / 100).toFixed(2);
const cents = v => { const n = Math.round(Number(v) * 100); if (!Number.isFinite(n) || n < 0) throw new Error('Dados fiscais: valor inválido'); return n; };
export function checkDigit(base) { let s = 0, w = 2; for (let i = base.length - 1; i >= 0; i--) { s += Number(base[i]) * w; w = w === 9 ? 2 : w + 1; } const d = 11 - s % 11; return d >= 10 ? 0 : d; }
export function localIso(now) { const d = new Date(now - 3 * 3600000); return d.toISOString().replace(/\.\d{3}Z$/, '-03:00'); }
export function qrCodeV2(url, key, tpAmb, cscId, csc) {
  const id = String(Number(cscId)), base = `${key}|2|${tpAmb}|${id}`;
  return `${url}?p=${base}|${createHash('sha1').update(base + csc).digest('hex').toUpperCase()}`;
}
function signer(pfx, password) {
  const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(pfx.toString('binary')), false, password);
  const certs = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
  const keys = [forge.pki.oids.pkcs8ShroudedKeyBag, forge.pki.oids.keyBag].flatMap(t => p12.getBags({ bagType: t })[t] ?? []).map(b => b.key).filter(Boolean);
  const cert = certs.map(b => b.cert).find(c => c && keys.some(k => k.n?.compareTo(c.publicKey.n) === 0));
  const key = keys.find(k => k.n?.compareTo(cert?.publicKey.n) === 0);
  if (!cert || !key) throw new Error('A1 sem chave de assinatura');
  return { privateKey: forge.pki.privateKeyToPem(key), publicCert: forge.pki.certificateToPem(cert) };
}
/** Builds and signs an NFC-e (model 65, layout 4.00) for a Simples Nacional issuer (CRT 1, CSOSN 102). */
export function buildNfce({ cnpj, environment, emitter, sale, number, serie = 1, csc, cscId, now = Date.now(), cNF = String(randomInt(10000000, 99999999)) }, pfx, password) {
  if (!['teste','producao'].includes(environment) || !/^\d{14}$/.test(cnpj)) throw new Error('Empresa ou ambiente inválido');
  const e = emitter, end = e?.endereco;
  if (!e?.ie || !/^\d{7}$/.test(end?.codigoMunicipio ?? '') || !end?.logradouro || !end?.bairro || !end?.municipio || !/^\d{8}$/.test(end?.cep ?? '')) throw new Error('Dados fiscais: cadastro da empresa na SEFAZ sem endereço completo');
  if (!/^\d{1,6}$/.test(cscId ?? '') || !/^[A-Za-z0-9]{16,36}$/.test(csc ?? '')) throw new Error('Dados fiscais: cadastre o CSC deste ambiente');
  if (!Number.isInteger(number) || number < 1 || number > 999999999) throw new Error('Dados fiscais: numeração inválida');
  const items = sale?.items ?? [], pays = sale?.payments ?? [];
  if (!items.length || items.length > 990 || !pays.length || pays.length > 100) throw new Error('Dados fiscais: venda sem itens ou pagamentos');
  const tpAmb = environment === 'producao' ? '1' : '2', homolog = tpAmb === '2', dh = localIso(now);
  const base = `52${dh.slice(2,4)}${dh.slice(5,7)}${cnpj}65${String(serie).padStart(3,'0')}${String(number).padStart(9,'0')}1${cNF}`;
  const key = base + checkDigit(base), id = 'NFe' + key;
  let vProd = 0, vDesc = 0;
  const det = items.map((it, i) => {
    const qty = Number(it.quantity); if (!(qty > 0) || qty > 99999999) throw new Error('Dados fiscais: quantidade inválida');
    const unit = cents(it.unitPrice), total = Math.round(qty * unit), disc = cents(it.discount ?? 0);
    if (disc > total) throw new Error('Dados fiscais: desconto maior que o item');
    if (!/^\d{8}$/.test(it.ncm ?? '')) throw new Error(`Dados fiscais: produto "${clean(it.description, 60)}" sem NCM de 8 dígitos`);
    vProd += total; vDesc += disc;
    const ean = /^\d{8}$|^\d{12,14}$/.test(it.barcode ?? '') ? it.barcode : 'SEM GTIN';
    const desc = homolog && i === 0 ? HOMOLOG_TEXT : clean(it.description, 120) || 'PRODUTO';
    const un = clean(it.unit || 'UN', 6) || 'UN', q = qty.toFixed(4), v = money(unit);
    return `<det nItem="${i+1}"><prod><cProd>${esc(clean(it.code, 60) || String(i+1))}</cProd><cEAN>${ean}</cEAN><xProd>${esc(desc)}</xProd><NCM>${it.ncm}</NCM>${/^\d{7}$/.test(it.cest ?? '') ? `<CEST>${it.cest}</CEST>` : ''}<CFOP>5102</CFOP><uCom>${esc(un)}</uCom><qCom>${q}</qCom><vUnCom>${v}</vUnCom><vProd>${money(total)}</vProd><cEANTrib>${ean}</cEANTrib><uTrib>${esc(un)}</uTrib><qTrib>${q}</qTrib><vUnTrib>${v}</vUnTrib>${disc ? `<vDesc>${money(disc)}</vDesc>` : ''}<indTot>1</indTot></prod><imposto><ICMS><ICMSSN102><orig>0</orig><CSOSN>102</CSOSN></ICMSSN102></ICMS></imposto></det>`;
  });
  const vNF = vProd - vDesc; let paid = 0;
  const detPag = pays.map(p => { if (!PAY.has(p.method)) throw new Error('Dados fiscais: forma de pagamento inválida'); const a = cents(p.amount); paid += a;
    const card = ['03','04','17'].includes(p.method) ? '<card><tpIntegra>2</tpIntegra></card>' : '';
    return `<detPag><tPag>${p.method}</tPag>${p.method === '99' ? '<xPag>Outros</xPag>' : ''}<vPag>${money(a)}</vPag>${card}</detPag>`; }).join('');
  if (paid < vNF) throw new Error('Dados fiscais: pagamentos menores que o total da nota');
  const troco = paid - vNF;
  const cpf = /^\d{11}$/.test(sale.customerCpf ?? '') ? sale.customerCpf : null;
  const dest = cpf ? `<dest><CPF>${cpf}</CPF>${homolog ? `<xNome>${HOMOLOG_TEXT}</xNome>` : ''}<indIEDest>9</indIEDest></dest>` : '';
  const z = '0.00';
  const inf = `<infNFe xmlns="${NFE}" versao="4.00" Id="${id}"><ide><cUF>52</cUF><cNF>${cNF}</cNF><natOp>VENDA</natOp><mod>65</mod><serie>${serie}</serie><nNF>${number}</nNF><dhEmi>${dh}</dhEmi><tpNF>1</tpNF><idDest>1</idDest><cMunFG>${end.codigoMunicipio}</cMunFG><tpImp>4</tpImp><tpEmis>1</tpEmis><cDV>${key[43]}</cDV><tpAmb>${tpAmb}</tpAmb><finNFe>1</finNFe><indFinal>1</indFinal><indPres>1</indPres><procEmi>0</procEmi><verProc>MutPDV 1.0</verProc></ide>`
    + `<emit><CNPJ>${cnpj}</CNPJ><xNome>${esc(clean(e.nome, 60) || 'EMITENTE')}</xNome>${e.fantasia ? `<xFant>${esc(clean(e.fantasia, 60))}</xFant>` : ''}<enderEmit><xLgr>${esc(clean(end.logradouro, 60))}</xLgr><nro>${esc(clean(end.numero || 'S/N', 60))}</nro>${end.complemento ? `<xCpl>${esc(clean(end.complemento, 60))}</xCpl>` : ''}<xBairro>${esc(clean(end.bairro, 60))}</xBairro><cMun>${end.codigoMunicipio}</cMun><xMun>${esc(clean(end.municipio, 60))}</xMun><UF>GO</UF><CEP>${end.cep}</CEP><cPais>1058</cPais><xPais>BRASIL</xPais></enderEmit><IE>${e.ie}</IE><CRT>1</CRT></emit>${dest}${det.join('')}`
    + `<total><ICMSTot><vBC>${z}</vBC><vICMS>${z}</vICMS><vICMSDeson>${z}</vICMSDeson><vFCP>${z}</vFCP><vBCST>${z}</vBCST><vST>${z}</vST><vFCPST>${z}</vFCPST><vFCPSTRet>${z}</vFCPSTRet><vProd>${money(vProd)}</vProd><vFrete>${z}</vFrete><vSeg>${z}</vSeg><vDesc>${money(vDesc)}</vDesc><vII>${z}</vII><vIPI>${z}</vIPI><vIPIDevol>${z}</vIPIDevol><vPIS>${z}</vPIS><vCOFINS>${z}</vCOFINS><vOutro>${z}</vOutro><vNF>${money(vNF)}</vNF></ICMSTot></total><transp><modFrete>9</modFrete></transp><pag>${detPag}${troco ? `<vTroco>${money(troco)}</vTroco>` : ''}</pag></infNFe>`;
  const g = GO[environment], qr = qrCodeV2(g.qr, key, tpAmb, cscId, csc);
  const xml = `<NFe xmlns="${NFE}">${inf}<infNFeSupl><qrCode><![CDATA[${qr}]]></qrCode><urlChave>${g.qr}</urlChave></infNFeSupl></NFe>`;
  const s = new SignedXml({ ...signer(pfx, password), canonicalizationAlgorithm: C14N, signatureAlgorithm: DS + 'rsa-sha1' });
  s.addReference({ xpath: `//*[local-name()='infNFe' and @Id='${id}']`, transforms: [DS + 'enveloped-signature', C14N], digestAlgorithm: DS + 'sha1', uri: id });
  s.computeSignature(xml, { location: { reference: "//*[local-name()='infNFeSupl']", action: 'after' } });
  return { key, number, total: money(vNF), qrCode: qr, xml: s.getSignedXml() };
}
export function envelope(signedNfe, lote) {
  return `<soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="${WS}"><enviNFe xmlns="${NFE}" versao="4.00"><idLote>${lote}</idLote><indSinc>1</indSinc>${signedNfe.replace(/^<\?xml[^>]*>/, '')}</enviNFe></nfeDadosMsg></soap12:Body></soap12:Envelope>`;
}
export function readAuthorization(xml, key, tpAmb) {
  const find = (n, k) => { if (!n || typeof n !== 'object') return null; if (k in n) return n[k]; for (const v of Object.values(n)) { const r = find(v, k); if (r) return r; } return null; };
  const tree = parseXml(xml), ret = find(tree, 'retEnviNFe');
  if (!ret) throw new Error('SEFAZ: resposta de autorização inválida');
  if (String(ret.tpAmb) !== tpAmb) throw new Error('SEFAZ: resposta de outro ambiente');
  const inf = ret.protNFe?.infProt;
  if (String(ret.cStat) !== '104' || !inf) return { state: 'rejected', code: String(ret.cStat ?? ''), message: String(ret.xMotivo ?? '') };
  if (inf.chNFe !== key) throw new Error('SEFAZ: resposta não corresponde à nota enviada');
  const code = String(inf.cStat), message = String(inf.xMotivo ?? '');
  if (['100','150'].includes(code)) { if (!/^\d{15}$/.test(inf.nProt ?? '')) throw new Error('SEFAZ: protocolo incompleto'); return { state: 'authorized', code, message, protocol: inf.nProt }; }
  if (['110','301','302','303'].includes(code)) return { state: 'denied', code, message };
  return { state: 'rejected', code, message };
}
export function procXml(signed, response) {
  const prot = response.match(/<protNFe\b[\s\S]*?<\/protNFe>/)?.[0];
  return `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="${NFE}" versao="4.00">${signed.replace(/^<\?xml[^>]*>/, '')}${prot ? prot.replace(/^<protNFe\b(?![^>]*xmlns=)/, `<protNFe xmlns="${NFE}"`) : ''}</nfeProc>`;
}
function post(host, pfx, password, body) {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: host, path: '/nfe/services/NFeAutorizacao4', method: 'POST', pfx, passphrase: password, minVersion: 'TLSv1.2', rejectUnauthorized: true, ca: CA, headers: { 'Content-Type': `application/soap+xml; charset=utf-8; action="${WS}/nfeAutorizacaoLote"`, 'Content-Length': Buffer.byteLength(body) } }, res => {
      let size = 0; const chunks = [];
      res.on('data', c => { size += c.length; if (size > 2000000) req.destroy(); else chunks.push(c); });
      res.on('error', () => reject(new Error('SEFAZ: não foi possível confirmar o resultado da emissão')));
      res.on('end', () => res.statusCode === 200 ? resolve(Buffer.concat(chunks).toString('utf8')) : reject(new Error('SEFAZ: não foi possível confirmar o resultado da emissão')));
    });
    const timer = setTimeout(() => req.destroy(), 40000);
    req.on('close', () => clearTimeout(timer)); req.on('error', () => reject(new Error('SEFAZ: não foi possível confirmar o resultado da emissão'))); req.end(body);
  });
}
/** Issues one NFC-e per sale reference. Never re-sends an uncertain attempt with a new number. */
export async function emitNfce(store, data, send = post, cadastro = consultCadastro) {
  const scope = scopeOf(data), t = store.get(scope);
  if (!t?.enabled || Date.parse(t.valid_until) <= Date.now()) throw new Error('Cadastre um certificado A1 válido');
  if (t.uf !== '52') throw new Error('Dados fiscais: emissão de NFC-e disponível apenas para Goiás');
  const ref = String(data.saleRef ?? '');
  if (!/^(test:)?[0-9a-f-]{36}$/.test(ref) || !UUID.test(ref.replace(/^test:/, ''))) throw new Error('Dados fiscais: venda inválida');
  if (data.environment === 'producao' && !store.nfceHomologated(scopeOf({ ...data, environment: 'teste' }))) throw new Error('Dados fiscais: emita uma NFC-e de teste autorizada em homologação antes de usar produção');
  const old = store.nfce(scope, ref);
  if (old && old.state !== 'rejected') return old;
  if (!store.acquireEvent(scope, Date.now())) throw new Error('Consulta em andamento. Aguarde alguns segundos e tente de novo');
  try {
    const { pfx, password } = store.credentials(scope); validateCertificate(pfx, password, data.cnpj);
    const csc = store.csc(scope); if (!csc) throw new Error('Dados fiscais: cadastre o CSC deste ambiente');
    const cad = await cadastro(store, scope), emitter = cad?.registros?.find(r => r.situacao === '1') ?? cad?.registros?.[0];
    if (!emitter || emitter.situacao !== '1') throw new Error('Dados fiscais: empresa não habilitada na SEFAZ-GO');
    if (!/SIMPLES/i.test(emitter.regime ?? '')) throw new Error('Dados fiscais: emissão disponível por enquanto só para empresas do Simples Nacional');
    const number = old?.number ?? store.nextNfceNumber(scope);
    const built = buildNfce({ ...data, emitter, sale: data.sale, number, csc: csc.csc, cscId: csc.cscId }, pfx, password);
    store.startNfce(scope, ref, built);
    let response;
    try { response = await send(GO[data.environment].host, pfx, password, envelope(built.xml, String(Date.now()).slice(-15))); }
    catch { store.finishNfce(scope, ref, { state: 'uncertain', message: 'Sem resposta confirmada da SEFAZ' }); return store.nfce(scope, ref); }
    let result; try { result = readAuthorization(response, built.key, data.environment === 'producao' ? '1' : '2'); } catch (e) { result = { state: 'uncertain', message: e.message }; }
    store.finishNfce(scope, ref, result, result.state === 'authorized' ? procXml(built.xml, response) : null);
    return store.nfce(scope, ref);
  } finally { store.releaseEvent(scope); }
}
