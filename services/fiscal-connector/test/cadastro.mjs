import assert from 'node:assert/strict';
import { readCadastro, cadastroEnvelope } from '../cadastro.mjs';
const xml='<?xml version="1.0"?><soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><nfeResultMsg><retConsCad xmlns="http://www.portalfiscal.inf.br/nfe" versao="2.00"><infCons><cStat>111</cStat><xMotivo>Consulta cadastro com uma ocorrencia</xMotivo><infCad><IE>101</IE><CNPJ>11222333000181</CNPJ><UF>GO</UF><cSit>0</cSit><indCredNFe>1</indCredNFe><xNome>EMPRESA</xNome><dUltSit>2026-01-02</dUltSit></infCad></infCons></retConsCad></nfeResultMsg></soap:Body></soap:Envelope>';
const r=readCadastro(xml);assert.equal(r.cStat,'111');assert.equal(r.registros[0].situacao,'0');assert.equal(r.registros[0].ie,'101');
assert.match(cadastroEnvelope('GO','11222333000181'),/<UF>GO<\/UF><CNPJ>11222333000181/);
console.log('cadastro ok');
