import { describe,it,expect } from 'vitest';
import { fiscalActionAllowed, scienceMessage } from './fiscal-connector';
describe('permissões do conector fiscal',()=>{
  it('somente proprietário cadastra ou remove A1',()=>{expect(fiscalActionAllowed('certificate',false,true)).toBe(false);expect(fiscalActionAllowed('delete',false,true)).toBe(false);expect(fiscalActionAllowed('certificate',true,false)).toBe(true);});
  it('gerente consulta notas, sem abrir acesso a operadores e conferentes',()=>{expect(fiscalActionAllowed('query',false,true)).toBe(true);expect(fiscalActionAllowed('query',false,false)).toBe(false);});
  it('apenas proprietário aprova ciência individual, gerente só lista resumos',()=>{expect(fiscalActionAllowed('science',false,true)).toBe(false);expect(fiscalActionAllowed('science',true,false)).toBe(true);expect(fiscalActionAllowed('summaries',false,true)).toBe(true);});
  it('retorno não vinculado e duplicidade não prometem XML ou confirmação de compra',()=>{expect(scienceMessage({state:'unlinked',code:'136'})).toContain('ainda não vinculada');expect(scienceMessage({state:'duplicate',code:'573'})).toContain('não foi possível comprovar');expect(scienceMessage({state:'uncertain'})).toContain('pode ter sido recebida');});
});
