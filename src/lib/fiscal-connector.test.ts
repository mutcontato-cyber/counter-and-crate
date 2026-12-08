import { describe,it,expect } from 'vitest';
import { fiscalActionAllowed, scienceMessage, recipientEventMessage } from './fiscal-connector';
describe('permissões do conector fiscal',()=>{
  it('somente proprietário envia declaração conclusiva; gerente lê histórico',()=>{expect(fiscalActionAllowed('recipient_event',false,true)).toBe(false);expect(fiscalActionAllowed('recipient_event',true,false)).toBe(true);expect(fiscalActionAllowed('event_history',false,true)).toBe(true);expect(fiscalActionAllowed('event_history',false,false)).toBe(false);});
  it('recusa não promete cancelamento nem trata resultado incerto como aceite',()=>{expect(recipientEventMessage({eventType:'210240',state:'accepted'})).toContain('não cancela');expect(recipientEventMessage({eventType:'210220',state:'uncertain'})).toContain('não reenvie');expect(recipientEventMessage({eventType:'210240',state:'rejected',code:'596'})).toContain('recusou');});
  it('somente proprietário cadastra o CSC da NFC-e',()=>{expect(fiscalActionAllowed('csc',false,true)).toBe(false);expect(fiscalActionAllowed('csc',true,false)).toBe(true);});
  it('somente proprietário cadastra ou remove A1',()=>{expect(fiscalActionAllowed('certificate',false,true)).toBe(false);expect(fiscalActionAllowed('delete',false,true)).toBe(false);expect(fiscalActionAllowed('certificate',true,false)).toBe(true);});
  it('gerente consulta notas, sem abrir acesso a operadores e conferentes',()=>{expect(fiscalActionAllowed('query',false,true)).toBe(true);expect(fiscalActionAllowed('query',false,false)).toBe(false);});
  it('apenas proprietário aprova ciência individual, gerente só lista resumos',()=>{expect(fiscalActionAllowed('science',false,true)).toBe(false);expect(fiscalActionAllowed('science',true,false)).toBe(true);expect(fiscalActionAllowed('summaries',false,true)).toBe(true);});
  it('retorno não vinculado e duplicidade não prometem XML ou confirmação de compra',()=>{expect(scienceMessage({state:'unlinked',code:'136'})).toContain('ainda não vinculada');expect(scienceMessage({state:'duplicate',code:'573'})).toContain('não foi possível comprovar');expect(scienceMessage({state:'uncertain'})).toContain('pode ter sido recebida');});
});
