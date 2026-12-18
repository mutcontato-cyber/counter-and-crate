import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { getRequestHeader } from '@tanstack/react-start/server';

export type BridgeContext = { supabase: SupabaseClient<Database>; userId: string };

/** VPS forwards only administrative work; the Cloud handler independently verifies the user. */
export async function forwardCloudOperation<T>(action: string, data: unknown, local: () => Promise<T>, envName = 'CLOUD_OPERATIONS_URL'): Promise<T> {
  const base = process.env[envName] ?? process.env['CLOUD_OPERATIONS_URL'];
  if (!base) return local();
  const url = new URL(base);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.lovable.app') || url.pathname !== '/api/public/cloud-operations' || url.username || url.password || url.search || url.hash) {
    throw new Error('Endereço inválido da conexão protegida');
  }
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const auth = getRequestHeader('authorization');
  if (auth) headers.set('Authorization', auth);
  let response: Response;
  try {
    response = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ action, data }), redirect: 'error', signal: AbortSignal.timeout(55000) });
  } catch { throw new Error('Não foi possível acessar o serviço de contas. Tente novamente'); }
  const result = await response.json().catch(() => null) as { result?: T; error?: string } | null;
  if (!response.ok || !result || !('result' in result)) throw new Error(result?.error || 'Não foi possível concluir a operação protegida');
  return result.result as T;
}
