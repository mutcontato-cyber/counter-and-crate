import { describe, it, expect, vi, afterEach } from 'vitest';
import { handleCloudOperations } from './cloud-operations.server';
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({ auth: { getUser: async () => ({ data: { user: null }, error: new Error('invalid') }) } })) }));
const request = (action: string, data: unknown = {}, auth?: string) => new Request('https://example.test/api/public/cloud-operations', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) }, body: JSON.stringify({ action, data }) });
afterEach(() => vi.unstubAllEnvs());
describe('VPS Cloud bridge access boundary', () => {
  it.each(['setMyLoginPhone','createEmployee','changeEmployeeRole','resetEmployeeAccess','connectCielo','cieloCredentialInfo','cieloCharge','cieloChargeStatus','cieloChargeCancel'])('requires a verified session for %s', async action => {
    const res = await handleCloudOperations(request(action)); expect(res.status).toBe(401); expect(res.headers.get('cache-control')).toBe('no-store');
  });
  it('rejects a forged token before administrative dispatch', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://example.test'); vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'public-test');
    expect((await handleCloudOperations(request('createEmployee', {}, 'Bearer forged'))).status).toBe(401);
  });
  it('does not expose arbitrary administrative operations', async () => { expect((await handleCloudOperations(request('deleteUser'))).status).toBe(400); });
  it('requires phone and password before public phone login', async () => { expect((await handleCloudOperations(request('signInWithPhone', { phone: '11999999999' }))).status).toBe(400); });
  it('bounds streamed bodies containing credentials', async () => { expect((await handleCloudOperations(request('signInWithPhone', { password: 'x'.repeat(17000) }))).status).toBe(413); });
});
