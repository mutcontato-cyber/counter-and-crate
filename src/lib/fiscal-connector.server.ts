import type { FiscalStatus } from './fiscal-connector';
type ConnectorDocument = { nsu: string; accessKey: string | null; xml: string };
export type ConnectorResult = FiscalStatus & { documents?: ConnectorDocument[] };
export async function connectorCommand(payload: Record<string, unknown>): Promise<ConnectorResult> {
  const base = process.env['FISCAL_CONNECTOR_URL'], secret = process.env['FISCAL_CONNECTOR_SECRET'];
  if (!base || !secret) throw new Error('O conector fiscal ainda não foi instalado. Configure a hospedagem antes de enviar o A1');
  const url = new URL(base);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('O endereço do conector fiscal precisa usar HTTPS');
  const body = JSON.stringify(payload), timestamp = String(Date.now()), nonce = crypto.randomUUID();
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${nonce}.${body}`));
  const signature = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
  let response: Response;
  try { response = await fetch(new URL('/v1/command',url), { method:'POST', redirect:'error', signal:AbortSignal.timeout(55000), headers:{'Content-Type':'application/json','x-mut-timestamp':timestamp,'x-mut-nonce':nonce,'x-mut-signature':signature},body }); }
  catch { throw new Error('Não foi possível acessar o conector fiscal. Verifique a hospedagem'); }
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(result?.error || 'Não foi possível realizar a operação fiscal');
  }
  const result = await response.json() as ConnectorResult;
  return { ...result, configured:true };
}
