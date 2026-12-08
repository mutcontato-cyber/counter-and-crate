import { describe,it,expect } from 'vitest';
import { fiscalActionAllowed } from './fiscal-connector';
describe('permissões do conector fiscal',()=>{
  it('somente proprietário cadastra ou remove A1',()=>{expect(fiscalActionAllowed('certificate',false,true)).toBe(false);expect(fiscalActionAllowed('delete',false,true)).toBe(false);expect(fiscalActionAllowed('certificate',true,false)).toBe(true);});
  it('gerente consulta notas, sem abrir acesso a operadores e conferentes',()=>{expect(fiscalActionAllowed('query',false,true)).toBe(true);expect(fiscalActionAllowed('query',false,false)).toBe(false);});
});
