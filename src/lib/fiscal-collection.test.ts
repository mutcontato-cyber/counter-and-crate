import { describe, expect, it, vi } from 'vitest';
import { collectAvailableInvoices } from './fiscal-collection';
describe('Coleta sequencial de todas as notas disponíveis', () => {
  it('continua lotes, esvazia pendentes e para no intervalo SEFAZ', async () => {
    const call = vi.fn().mockResolvedValueOnce({registered:true,nsu:'50',nextAt:0,pending:2,imported:10}).mockResolvedValueOnce({registered:true,nsu:'50',nextAt:0,pending:0,imported:2}).mockResolvedValueOnce({registered:true,nsu:'75',nextAt:3600000,pending:0,imported:7});
    expect((await collectAvailableInvoices(call,'query',()=>100)).imported).toBe(19);
    expect(call.mock.calls).toEqual([['query'],['pending'],['query']]);
  });
  it('não repete consultas durante espera nem envia ciência', async () => {
    const call=vi.fn().mockResolvedValue({registered:true,nsu:'50',nextAt:3600000,pending:0});
    await collectAvailableInvoices(call,'query',()=>100);
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledWith('query');
  });
  it('para se a consulta não avança ou falha a importação', async () => {
    const call=vi.fn().mockResolvedValue({registered:true,nsu:'50',nextAt:0,pending:0});
    await collectAvailableInvoices(call,'query',()=>100);
    expect(call).toHaveBeenCalledTimes(2);
    const failed=vi.fn().mockResolvedValue({registered:true,pending:10,errors:['Falha ao importar']});
    await collectAvailableInvoices(failed,'query'); expect(failed).toHaveBeenCalledTimes(1);
  });
});
