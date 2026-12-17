import { describe, expect, it } from "vitest";
import { signRecoveryRequest, verifyRecoveryRequest, RECOVERY_MAX_SKEW_MS } from "./recovery-signature";
import { buildMessage, safeAddress } from "./smtp-message";

const b64 = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
async function pair() {
  const keys = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as CryptoKeyPair;
  return { priv: b64(await crypto.subtle.exportKey("pkcs8", keys.privateKey)), pub: b64(await crypto.subtle.exportKey("spki", keys.publicKey)) };
}

describe("pedido assinado de recuperação", () => {
  it("aceita só o pedido assinado pela chave do servidor, sem alteração e dentro do prazo", async () => {
    const own = await pair(), other = await pair();
    const body = JSON.stringify({ action: "recoveryToken", data: { email: "a@b.com" } });
    const now = 1_800_000_000_000;
    const { timestamp, signature } = await signRecoveryRequest(own.priv, body, now);
    expect(await verifyRecoveryRequest(own.pub, body, timestamp, signature, now)).toBe(true);
    expect(await verifyRecoveryRequest(other.pub, body, timestamp, signature, now)).toBe(false);
    expect(await verifyRecoveryRequest(own.pub, body.replace("a@b.com", "x@b.com"), timestamp, signature, now)).toBe(false);
    expect(await verifyRecoveryRequest(own.pub, body, timestamp, signature, now + RECOVERY_MAX_SKEW_MS + 1)).toBe(false);
    expect(await verifyRecoveryRequest(own.pub, body, "", "", now)).toBe(false);
  });
});

describe("mensagem de e-mail", () => {
  it("recusa endereço com quebra de linha e codifica o assunto", () => {
    expect(safeAddress("a@b.com")).toBe(true);
    expect(safeAddress("a@b.com\r\nBcc: x@y.com")).toBe(false);
    const base = { fromName: "MutPDV", fromAddress: "contato@mutpdv.com.br", subject: "Crie sua nova senha — ação", html: "<p>olá</p>", text: "olá", messageId: "1@mutpdv.com.br", date: new Date(0), boundary: "b" };
    const message = buildMessage({ ...base, to: "a@b.com" });
    expect(message).toContain("To: <a@b.com>");
    expect(message).not.toContain("ação");
    expect(message).toContain("Date: Thu, 01 Jan 1970 00:00:00 +0000");
    expect(() => buildMessage({ ...base, to: "a@b.com\r\nBcc: x@y.com" })).toThrow();
  });
});
