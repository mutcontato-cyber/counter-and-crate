import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { SignedXml } from 'xml-crypto';
import forge from 'node-forge';
import { fixture } from './certificate-fixture.mjs';
import { Store } from '../store.mjs';
import { scopeOf, parseXml } from '../core.mjs';
import { buildNfce, checkDigit, qrCodeV2, readAuthorization, emitNfce, HOMOLOG_TEXT } from '../nfce.mjs';
const config = { companyId: '11111111-1111-4111-8111-111111111111', cnpj: '12345678000199', uf: '52' };
const emitter = { ie: '109023293', situacao: '1', regime: 'MICRO EPP/SIMPLES NACIONAL', nome: 'EMPRESA TESTE', endereco: { logradouro: 'RUA 2', numero: 'S/N', bairro: 'CENTRO', codigoMunicipio: '5220207', municipio: 'SAO MIGUEL DO ARAGUAIA', cep: '76590000' } };
const sale = { items: [{ code: 'A1', description: 'Arroz', ncm: '10063021', unit: 'UN', quantity: 2, unitPrice: 5.5, discount: 1 }], payments: [{ method: '01', amount: 20 }] };
const cert = pfx => forge.pki.certificateToPem(forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(pfx.toString('binary')), false, 'fixture-only').getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag][0].cert);
const csc = 'ABCDEF1234567890ABCD';
test('monta NFC-e assinada com chave, totais, troco e QR-Code v2 corretos', () => {
  const pfx = fixture(), b = buildNfce({ ...config, environment: 'teste', emitter, sale, number: 7, csc, cscId: '000001', now: Date.parse('2026-12-08T15:00:00Z'), cNF: '12345678' }, pfx, 'fixture-only');
  assert.equal(b.key.length, 44); assert.equal(b.key.slice(20, 22), '65'); assert.equal(Number(b.key[43]), checkDigit(b.key.slice(0, 43)));
  assert.equal(b.total, '10.00'); assert.match(b.xml, /<vTroco>10.00<\/vTroco>/); assert.match(b.xml, /<vDesc>1.00<\/vDesc>/);
  assert.ok(b.xml.includes(HOMOLOG_TEXT)); assert.match(b.xml, /<tpAmb>2<\/tpAmb>/); assert.match(b.xml, /<dhEmi>2026-12-08T12:00:00-03:00<\/dhEmi>/);
  const base = `${b.key}|2|2|1`; assert.equal(b.qrCode, `https://nfewebhomolog.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe?p=${base}|${createHash('sha1').update(base + csc).digest('hex').toUpperCase()}`);
  assert.ok(parseXml(b.xml).NFe.infNFeSupl);
  const sig = b.xml.match(/<Signature\b[\s\S]*?<\/Signature>/)[0], v = new SignedXml({ publicCert: cert(pfx) }); v.loadSignature(sig);
  assert.equal(v.checkSignature(b.xml), true); assert.equal(v.checkSignature(b.xml.replace('<vNF>10.00', '<vNF>1.00')), false);
});
test('recusa produto sem NCM e pagamento menor que o total', () => {
  const pfx = fixture(), base = { ...config, environment: 'teste', emitter, number: 1, csc, cscId: '1' };
  assert.throws(() => buildNfce({ ...base, sale: { ...sale, items: [{ ...sale.items[0], ncm: '' }] } }, pfx, 'fixture-only'), /NCM/);
  assert.throws(() => buildNfce({ ...base, sale: { ...sale, payments: [{ method: '01', amount: 5 }] } }, pfx, 'fixture-only'), /menores/);
});
test('lê autorização 100 e rejeição sem confundir', () => {
  const key = '5'.repeat(44), ok = `<retEnviNFe xmlns="http://www.portalfiscal.inf.br/nfe"><tpAmb>2</tpAmb><cStat>104</cStat><protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat><xMotivo>Autorizado</xMotivo><nProt>152260000000001</nProt></infProt></protNFe></retEnviNFe>`;
  assert.deepEqual(readAuthorization(ok, key, '2').state, 'authorized');
  assert.equal(readAuthorization(ok.replace('<cStat>100', '<cStat>778'), key, '2').state, 'rejected');
  assert.throws(() => readAuthorization(ok, key, '1'), /ambiente/);
});
function setup() { const db = new Store(':memory:', randomBytes(32)), pfx = fixture(); for (const environment of ['teste', 'producao']) { const s = scopeOf({ ...config, environment }); db.save(s, { ...config, environment, password: 'fixture-only' }, pfx, '2099-01-01T00:00:00Z'); db.saveCsc(s, '1', csc); } return db; }
test('emite uma vez por venda, não reenvia incerta e só libera produção após teste autorizado', async () => {
  const db = setup(), saleRef = randomUUID(), cad = async () => ({ registros: [emitter] }); let sent = 0;
  const reply = (body) => { const key = body.match(/Id="NFe(\d{44})"/)[1]; return `<retEnviNFe xmlns="http://www.portalfiscal.inf.br/nfe"><tpAmb>2</tpAmb><cStat>104</cStat><protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat><xMotivo>ok</xMotivo><nProt>152260000000001</nProt></infProt></protNFe></retEnviNFe>`; };
  await assert.rejects(emitNfce(db, { ...config, environment: 'producao', saleRef, sale }, async () => '', cad), /homologação/);
  const lost = await emitNfce(db, { ...config, environment: 'teste', saleRef, sale }, async () => { sent++; throw new Error('x'); }, cad);
  assert.equal(lost.state, 'uncertain'); const again = await emitNfce(db, { ...config, environment: 'teste', saleRef, sale }, async () => { sent++; return ''; }, cad);
  assert.equal(again.state, 'uncertain'); assert.equal(sent, 1);
  const r = await emitNfce(db, { ...config, environment: 'teste', saleRef: randomUUID(), sale }, async (h, p, w, body) => { sent++; return reply(body); }, cad);
  assert.equal(r.state, 'authorized'); assert.equal(r.number, 2); assert.match(r.xml, /<nfeProc[\s\S]*<protNFe/);
  assert.ok(db.nfceHomologated(scopeOf({ ...config, environment: 'teste' })));
});
