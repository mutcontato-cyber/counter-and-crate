/**
 * O servidor do domínio próprio assina o pedido de código de recuperação com uma
 * chave privada que só existe nele. O serviço de contas confere com a chave
 * pública abaixo, então ninguém mais consegue pedir um código em nome de outra pessoa.
 */
export const RECOVERY_PUBLIC_KEY = "MCowBQYDK2VwAyEAEc9ySopVuG86zdP+anr0xrZ0Czw05y2vQPyLt6UTDGE=";
export const RECOVERY_MAX_SKEW_MS = 120_000;

const encoder = new TextEncoder();
function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const raw = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
function toBase64(bytes: Uint8Array): string {
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw);
}

export async function signRecoveryRequest(privateKey: string, body: string, now = Date.now()) {
  const key = await crypto.subtle.importKey("pkcs8", fromBase64(privateKey), "Ed25519", false, ["sign"]);
  const timestamp = String(now);
  const signature = await crypto.subtle.sign("Ed25519", key, encoder.encode(`${timestamp}.${body}`));
  return { timestamp, signature: toBase64(new Uint8Array(signature)) };
}

export async function verifyRecoveryRequest(publicKey: string, body: string, timestamp: string, signature: string, now = Date.now()): Promise<boolean> {
  if (!/^\d{13}$/.test(timestamp) || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false;
  if (Math.abs(now - Number(timestamp)) > RECOVERY_MAX_SKEW_MS) return false;
  try {
    const key = await crypto.subtle.importKey("spki", fromBase64(publicKey), "Ed25519", false, ["verify"]);
    return await crypto.subtle.verify("Ed25519", key, fromBase64(signature), encoder.encode(`${timestamp}.${body}`));
  } catch {
    return false;
  }
}
