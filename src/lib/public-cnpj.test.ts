import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookupTradeName, publicCnpj } from './public-cnpj';

afterEach(() => vi.unstubAllGlobals());
describe('Nome fantasia pela consulta pública de CNPJ', () => {
  it('normaliza CNPJ sem enviar CPF ou documentos inválidos', () => {
    expect(publicCnpj('19.131.243/0001-97')).toBe('19131243000197');
    expect(publicCnpj('123.456.789-00')).toBeNull();
    expect(publicCnpj('')).toBeNull();
    expect(publicCnpj('https://site/19131243000197')).toBeNull();
  });
  it('obtém apenas o nome fantasia do mesmo CNPJ sem credenciais', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ cnpj: '19131243000197', nome_fantasia: ' REDE PELO CONHECIMENTO LIVRE ' })));
    vi.stubGlobal('fetch', fetcher);
    expect(await lookupTradeName('19131243000197')).toBe('REDE PELO CONHECIMENTO LIVRE');
    expect(fetcher).toHaveBeenCalledWith('https://brasilapi.com.br/api/cnpj/v1/19131243000197', expect.objectContaining({ credentials: 'omit', referrerPolicy: 'no-referrer' }));
  });
  it('não inventa nome nem usa razão social quando o cadastro não tem fantasia', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ cnpj: '19131243000197', nome_fantasia: '', razao_social: 'Razão Ltda' }))));
    expect(await lookupTradeName('19131243000197')).toBeNull();
  });
  it('rejeita resposta de outra empresa', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ cnpj: '00000000000191', nome_fantasia: 'Outra empresa' }))));
    await expect(lookupTradeName('19131243000197')).rejects.toThrow('confirmar o CNPJ');
  });
  it('trata falta de cadastro e indisponibilidade sem substituir os dados fiscais', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(new Response(null, { status: 503 })));
    expect(await lookupTradeName('19131243000197')).toBeNull();
    await expect(lookupTradeName('19131243000197')).rejects.toThrow('indisponível');
  });
});