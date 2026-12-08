import { describe, expect, it } from 'vitest';
import { allInvoicePages, inInvoicePeriod, invoiceDate, monthRange, readInvoiceXml } from './invoice-view';
describe('Leitura e histórico de notas', () => {
  it('exibe dia mês e ano sem mudar a data do XML', () => {
    expect(invoiceDate('2026-01-31T23:50:00-03:00')).toBe('31/01/2026');
  });
  it('filtra todas as notas do mês incluindo o último dia', () => {
    expect(monthRange('2024-02')).toEqual({from:'2024-02-01',to:'2024-02-29'});
    expect(inInvoicePeriod('2024-02-29T23:59:59-03:00','2024-02-01','2024-02-29')).toBe(true);
    expect(inInvoicePeriod('2024-03-01','2024-02-01','2024-02-29')).toBe(false);
    expect(inInvoicePeriod('2020-01-01')).toBe(true);
  });
  it('não corta notas depois das primeiras 500', async () => {
    const rows = Array.from({length:1101},(_,i)=>i);
    expect(await allInvoicePages(async (start,end)=>rows.slice(start,end+1))).toEqual(rows);
  });
  it('mostra produtos e todos os campos inclusive impostos e atributos', () => {
    const xml='<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe123"><ide><dhEmi>2026-12-08T16:28:00-03:00</dhEmi></ide><det nItem="1"><prod><cProd>ABC</cProd><xProd>Arroz</xProd><qCom>3</qCom><uCom>UN</uCom><vUnCom>10</vUnCom><vProd>30</vProd></prod><imposto><ICMS><vICMS>2.50</vICMS></ICMS></imposto></det></infNFe></NFe></nfeProc>';
    const result=readInvoiceXml(xml);
    expect(result.products[0]).toMatchObject({description:'Arroz',quantity:'3',total:'30'});
    expect(result.issuedAt).toBe('2026-12-08T16:28:00-03:00');
    expect(result.fields.some(f=>f.path.endsWith('/vICMS[1]')&&f.value==='2.50')).toBe(true);
    expect(result.fields.some(f=>f.path.endsWith('/@Id')&&f.value==='NFe123')).toBe(true);
  });
  it('não inventa produtos em resumos e rejeita entidades externas', () => {
    expect(readInvoiceXml('<resNFe><dhEmi>2026-01-01</dhEmi></resNFe>')).toMatchObject({summary:true,products:[]});
    expect(()=>readInvoiceXml('<!DOCTYPE x><x/>')).toThrow();
  });
  it('separa razão social e nome fantasia do emitente e destinatário', () => {
    const result = readInvoiceXml('<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe><emit><CNPJ>11111111000111</CNPJ><xNome>Fornecedor Ltda</xNome><xFant>Mercado Fornecedor</xFant></emit><dest><CNPJ>22222222000122</CNPJ><xNome>Comprador Ltda</xNome><xFant>Sacolão Comprador</xFant></dest></infNFe></NFe></nfeProc>');
    expect(result.issuer).toEqual({ legalName: 'Fornecedor Ltda', tradeName: 'Mercado Fornecedor', document: '11111111000111' });
    expect(result.recipient).toEqual({ legalName: 'Comprador Ltda', tradeName: 'Sacolão Comprador', document: '22222222000122' });
  });
  it('não substitui nome fantasia ausente pela razão social ou por outra empresa', () => {
    const result = readInvoiceXml('<NFe><infNFe><emit><xNome>Fornecedor Ltda</xNome></emit><dest><xNome>Comprador Ltda</xNome><xFant>Sacolão</xFant></dest></infNFe></NFe>');
    expect(result.issuer.tradeName).toBe('');
    expect(result.recipient.tradeName).toBe('Sacolão');
    expect(readInvoiceXml('<resNFe><xNome>Fornecedor Ltda</xNome><CNPJ>11111111000111</CNPJ></resNFe>').issuer).toEqual({ legalName: 'Fornecedor Ltda', tradeName: '', document: '11111111000111' });
  });
});
