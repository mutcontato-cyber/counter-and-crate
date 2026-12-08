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
    const rpc = vi.fn(async (name: string) => ({ data: name === 'is_owner' ? owner : false, error: null }));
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
});