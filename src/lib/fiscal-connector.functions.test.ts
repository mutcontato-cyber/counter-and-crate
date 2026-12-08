import { afterEach, describe, expect, it, vi } from 'vitest';
import { fiscalConnector } from './fiscal-connector.functions';

vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: unknown) => fn };
    return chain;
  },
}));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
const { command } = vi.hoisted(() => ({ command: vi.fn() }));
vi.mock('./fiscal-connector.server', () => ({ connectorCommand: command }));
afterEach(() => vi.clearAllMocks());

describe('histórico do A1 após operação no conector', () => {
  const companyId = '421082da-6624-43f3-9f4c-c0ad83680062';
  function setup(owner = true) {
    const single = vi.fn(async () => ({ data: { cnpj: '12345678000199' }, error: null }));
    const rpc = vi.fn(async (name: string) => ({ data: name === 'is_owner' ? owner : ['fiscal_science_approval','fiscal_manifestation_approval'].includes(name) ? '33333333-3333-4333-8333-333333333333' : false, error: null }));
    const from = vi.fn(() => ({ select: () => ({ eq: () => ({ single }) }) }));
    const context = { userId: 'authenticated-owner', supabase: { from, rpc } };
    const run = fiscalConnector as unknown as (input: { data: Record<string, unknown>; context: typeof context }) => Promise<{ registered: boolean }>;
    return { run, context, rpc, from };
  }
  it.each(['certificate', 'delete'])('registra %s pela sessão autenticada, sem inserção direta nem segredos', async action => {
    const { run, context, rpc, from } = setup();
    command.mockResolvedValue({ registered: action === 'certificate' });
    const result = await run({ data: { companyId, environment: 'producao', action, pfx: 'test-only-content', password: 'test-only-password', uf: '35' }, context });
    expect(result.registered).toBe(action === 'certificate');
    expect(rpc).toHaveBeenCalledWith('fiscal_connector_audit', { p_company: companyId, p_action: action, p_environment: 'producao' });
    expect(from).not.toHaveBeenCalledWith('audit_log');
    expect(command).toHaveBeenCalledOnce();
  });
  it('recusa cadastro de outro usuário antes de enviar A1 ou registrar histórico', async () => {
    const { run, context, rpc } = setup(false);
    await expect(run({ data: { companyId, environment: 'producao', action: 'certificate' }, context })).rejects.toThrow('Sem permissão');
    expect(command).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalledWith('fiscal_connector_audit', expect.anything());
  });
  it('não envia ciência sem aprovação individual', async () => {
    const { run, context, rpc }=setup();
    await expect(run({data:{companyId,environment:'producao',action:'science',accessKey:'1'.repeat(44)},context})).rejects.toThrow('aprovação individual');
    expect(command).not.toHaveBeenCalled();expect(rpc).not.toHaveBeenCalledWith('fiscal_science_approval',expect.anything());
  });
  it('recusa ciência de usuário sem função de proprietário antes de qualquer envio', async () => {
    const { run, context }=setup(false);
    await expect(run({data:{companyId,environment:'producao',action:'science',accessKey:'1'.repeat(44),approved:true},context})).rejects.toThrow('Sem permissão');
    expect(command).not.toHaveBeenCalled();
  });
  it('registra aprovação da chave exata antes do pedido assinado de ciência', async () => {
    const { run, context, rpc }=setup();command.mockResolvedValue({registered:true,manifestation:{state:'accepted',protocol:'123456789012345'}});
    const accessKey='1'.repeat(44);
    await run({data:{companyId,environment:'producao',action:'science',accessKey,approved:true},context});
    expect(rpc).toHaveBeenCalledWith('fiscal_science_approval',{p_company:companyId,p_environment:'producao',p_key:accessKey});
    expect(command).toHaveBeenCalledWith(expect.objectContaining({action:'science',accessKey,approved:true,actorId:context.userId,approvalId:'33333333-3333-4333-8333-333333333333'}));
    expect(rpc.mock.invocationCallOrder.at(-1)).toBeLessThan(command.mock.invocationCallOrder[0]!);
  });
  it('falha no registro da aprovação impede o envio à SEFAZ',async()=>{
    const {run,context,rpc}=setup();rpc.mockImplementation(async(name:string)=>({data:name==='is_owner'?true:false,error:null}));
    await expect(run({data:{companyId,environment:'producao',action:'science',accessKey:'1'.repeat(44),approved:true},context})).rejects.toThrow('Nenhuma ciência foi enviada');expect(command).not.toHaveBeenCalled();
  });
  it('desconhecimento exige aprovação e função de proprietário antes de qualquer envio',async()=>{
    const {run,context}=setup();
    await expect(run({data:{companyId,environment:'producao',action:'recipient_event',accessKey:'1'.repeat(44),eventType:'210220'},context})).rejects.toThrow('aprovação individual');
    const other=setup(false);await expect(other.run({data:{companyId,environment:'producao',action:'recipient_event',accessKey:'1'.repeat(44),eventType:'210220',approved:true},context:other.context})).rejects.toThrow('Sem permissão');
    expect(command).not.toHaveBeenCalled();
  });
  it('recusa total exige justificativa válida',async()=>{
    const {run,context}=setup();
    await expect(run({data:{companyId,environment:'producao',action:'recipient_event',accessKey:'1'.repeat(44),eventType:'210240',approved:true,justification:'curta'},context})).rejects.toThrow('15 a 255');
    expect(command).not.toHaveBeenCalled();
  });
  it('registra consentimento da chave, tipo e motivo exatos antes do envio',async()=>{
    const {run,context,rpc}=setup(),reason='Recusei toda a mercadoria porque veio danificada';
    command.mockResolvedValue({registered:true,eventHistory:[],recipientEvent:{eventType:'210240',state:'accepted'}});
    await run({data:{companyId,environment:'producao',action:'recipient_event',accessKey:'1'.repeat(44),eventType:'210240',approved:true,justification:reason},context});
    expect(rpc).toHaveBeenCalledWith('fiscal_manifestation_approval',{p_company:companyId,p_environment:'producao',p_key:'1'.repeat(44),p_event:'210240',p_justification:reason});
    expect(command).toHaveBeenCalledWith(expect.objectContaining({eventType:'210240',justification:reason,actorId:context.userId,approvalId:'33333333-3333-4333-8333-333333333333'}));
    expect(rpc.mock.invocationCallOrder.at(-1)).toBeLessThan(command.mock.invocationCallOrder[0]!);
  });
  it('falha ao persistir consentimento impede manifestação conclusiva',async()=>{
    const {run,context,rpc}=setup();rpc.mockImplementation(async(name:string)=>({data:name==='is_owner'?true:false,error:null}));
    await expect(run({data:{companyId,environment:'producao',action:'recipient_event',accessKey:'1'.repeat(44),eventType:'210220',approved:true},context})).rejects.toThrow('Nenhuma manifestação');
    expect(command).not.toHaveBeenCalled();
  });
});