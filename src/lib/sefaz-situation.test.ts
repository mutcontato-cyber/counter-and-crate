import { describe, expect, it } from 'vitest';
import { sefazSituation } from './sefaz-situation';
const now = Date.parse('2026-12-08T00:00:00Z');
describe('sefazSituation', () => {
  it('sem certificado = não conectado', () => expect(sefazSituation({ configured: true, registered: false }, null, now).level).toBe('disconnected'));
  it('sem pendências = OK', () => expect(sefazSituation({ configured: true, registered: true, validUntil: '2027-12-01' }, null, now).level).toBe('ok'));
  it('certificado vencido = pendência', () => expect(sefazSituation({ configured: true, registered: true, validUntil: '2026-11-01' }, null, now).level).toBe('warning'));
  it('notas pendentes = pendência', () => expect(sefazSituation({ configured: true, registered: true, validUntil: '2027-12-01', pending: 2 }, null, now).issues[0]?.title).toContain("2 nota"));
});
