import { describe, expect, it } from 'vitest';
import { invoiceProblemEvent } from './invoice-problem';
describe('Declaração conforme o problema da nota',()=>{
  it('compra desconhecida usa desconhecimento da operação',()=>expect(invoiceProblemEvent('unknown')).toBe('210220'));
  it('recusa total usa operação não realizada',()=>expect(invoiceProblemEvent('refused')).toBe('210240'));
  it.each(['wrong','missing','damaged'])('%s registra ocorrência, sem declaração fiscal',choice=>expect(invoiceProblemEvent(choice)).toBeNull());
});