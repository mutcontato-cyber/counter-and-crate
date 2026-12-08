import { describe, expect, it } from 'vitest';
import { sefazSituation } from './sefaz-situation';
const now = Date.parse('2026-12-08T00:00:00Z');
describe('sefazSituation', () => {
  it('sem certificado = não conectado', () => expect(sefazSituation({ configured: true, registered: false }, null, now).level).toBe('disconnected'));
  it('sem pendências = OK', () => expect(sefazSituation({ configured: true, registered: true, validUntil: '2027-12-01' }, null, now).level).toBe('ok'));
  it('certificado vencido = pendência', () => expect(sefazSituation({ configured: true, registered: true, validUntil: '2026-11-01' }, null, now).level).toBe('warning'));
  
});
describe('sefazSituation cadastro', () => {
  const base = { configured: true, registered: true, validUntil: '2027-12-01' };
  const row = { ie: '1', uf: 'GO', situacao: '1', credNFe: '1', credCTe: null, nome: null, fantasia: null, regime: null, cnae: null, inicio: null, ultimaSituacao: null, baixa: null, ieUnica: null, ieAtual: null };
  it('habilitada = OK', () => expect(sefazSituation({ ...base, summaries: 20, cadastro: { supported: true, uf: 'GO', cStat: '111', registros: [row] } }, null, now).level).toBe('ok'));
  it('não habilitada = pendência', () => expect(sefazSituation({ ...base, cadastro: { supported: true, uf: 'GO', cStat: '111', registros: [{ ...row, situacao: '0' }] } }, null, now).issues[0]?.title).toContain('não habilitada'));
});
