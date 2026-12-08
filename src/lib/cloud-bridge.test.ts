import { afterEach, describe, expect, it, vi } from 'vitest';
import { forwardCloudOperation } from './cloud-bridge.server';
vi.mock('@tanstack/react-start/server', () => ({ getRequestHeader: () => 'Bearer verified-user-session' }));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe('VPS administrative forwarding', () => {
  it('keeps normal Cloud execution local when no bridge is configured', async () => {
    vi.stubEnv('CLOUD_OPERATIONS_URL', ''); const local = vi.fn(async () => ({ ok: true }));
    expect(await forwardCloudOperation('createEmployee', {}, local)).toEqual({ ok: true }); expect(local).toHaveBeenCalledOnce();
  });
  it('forwards the caller session without running administrative code on the VPS', async () => {
    vi.stubEnv('CLOUD_OPERATIONS_URL', 'https://example.lovable.app/api/public/cloud-operations');
    const network = vi.fn(async (_url: unknown, options?: RequestInit) => {
      expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer verified-user-session');
      expect(JSON.parse(options?.body as string)).toEqual({ action: 'createEmployee', data: { companyId: 'tenant' } });
      return Response.json({ result: { ok: true } });
    }); vi.stubGlobal('fetch', network); const local = vi.fn(async () => ({ ok: false }));
    expect(await forwardCloudOperation('createEmployee', { companyId: 'tenant' }, local)).toEqual({ ok: true }); expect(local).not.toHaveBeenCalled();
  });
  it('does not fall back to local administrative work if the bridge refuses access', async () => {
    vi.stubEnv('CLOUD_OPERATIONS_URL', 'https://example.lovable.app/api/public/cloud-operations');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Sem permissão' }, { status: 403 }))); const local = vi.fn(async () => true);
    await expect(forwardCloudOperation('createEmployee', {}, local)).rejects.toThrow('Sem permissão'); expect(local).not.toHaveBeenCalled();
  });
  it('rejects an arbitrary destination before sending the caller token', async () => {
    vi.stubEnv('CLOUD_OPERATIONS_URL', 'https://attacker.example/api/public/cloud-operations'); const network = vi.fn(); vi.stubGlobal('fetch', network);
    await expect(forwardCloudOperation('createEmployee', {}, async () => true)).rejects.toThrow('Endereço inválido'); expect(network).not.toHaveBeenCalled();
  });
});
