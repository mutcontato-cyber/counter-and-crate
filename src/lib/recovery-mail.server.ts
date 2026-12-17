import * as React from "react";
import { recoveryEmailInput } from "./recovery-mail.inputs";
import { signRecoveryRequest } from "./recovery-signature";
import { PUBLIC_SITE_URL } from "./site";

const SITE_NAME = "MutPDV";
const SITE_URL = PUBLIC_SITE_URL;
export type RecoveryResult = { mode: "sent" | "default" };

/** Roda no serviço de contas: cria o código de uso único sem enviar nenhum e-mail. */
export async function recoveryTokenOperation(input: { email: string }): Promise<{ tokenHash: string | null }> {
  // Contas que entram só por telefone não têm caixa de e-mail real.
  if (input.email.endsWith("@tel.mutpdv.app")) return { tokenHash: null };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.auth.admin.generateLink({ type: "recovery", email: input.email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) return { tokenHash: null };
  return { tokenHash };
}

function smtpConfig() {
  const host = process.env["SMTP_HOST"], user = process.env["SMTP_USER"], password = process.env["SMTP_PASSWORD_B64"];
  const key = process.env["RECOVERY_SIGNING_KEY"], bridge = process.env["RECOVERY_BRIDGE_URL"] ?? process.env["CLOUD_OPERATIONS_URL"];
  if (!host || !user || !password || !key || !bridge) return null;
  const url = new URL(bridge);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".lovable.app") || url.pathname !== "/api/public/cloud-operations") return null;
  return { host, port: Number(process.env["SMTP_PORT"] ?? 465), user, password: Buffer.from(password, "base64").toString("utf8"), fromName: SITE_NAME, key, url };
}

/** Fora do domínio próprio, pede a ele que envie o e-mail, para a mensagem ser sempre a mesma. */
async function relayRecovery(email: string): Promise<RecoveryResult> {
  try {
    const response = await fetch(`${SITE_URL}/api/public/recovery-mail`, {
      method: "POST", body: JSON.stringify({ email }), redirect: "error", signal: AbortSignal.timeout(40000),
      headers: { "Content-Type": "application/json" },
    });
    const payload = (await response.json().catch(() => null)) as { mode?: string } | null;
    return { mode: response.ok && payload?.mode === "sent" ? "sent" : "default" };
  } catch {
    return { mode: "default" };
  }
}

/**
 * Roda no servidor do domínio próprio: pede o código ao serviço de contas e envia
 * o e-mail pelo servidor de e-mail da empresa. Não há envio reserva por outro
 * remetente: se o pedido falhar, devolve "default" e a tela pede para tentar
 * de novo. O pedido ao serviço de contas é tentado duas vezes, porque a
 * primeira chamada pode só acordar o serviço.
 */
export async function requestRecoveryOperation(input: unknown, relay = true): Promise<RecoveryResult> {
  const { email } = recoveryEmailInput(input);
  const config = smtpConfig();
  if (!config) return relay ? relayRecovery(email) : { mode: "default" };
  const body = JSON.stringify({ action: "recoveryToken", data: { email } });
  let tokenHash: string | null = null;
  let answered = false;
  for (let attempt = 1; attempt <= 2 && !answered; attempt++) {
    if (attempt > 1) await new Promise((resolve) => setTimeout(resolve, 2000));
    const { timestamp, signature } = await signRecoveryRequest(config.key, body);
    try {
      const response = await fetch(config.url, {
        method: "POST", body, redirect: "error", signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json", "X-MutPDV-Timestamp": timestamp, "X-MutPDV-Signature": signature },
      });
      const payload = (await response.json().catch(() => null)) as { result?: { tokenHash?: string | null } } | null;
      if (!response.ok || !payload?.result) {
        console.error("Recuperação de senha: serviço de contas recusou o pedido", response.status, "tentativa", attempt);
        continue;
      }
      tokenHash = payload.result.tokenHash ?? null;
      answered = true;
    } catch (error) {
      console.error("Recuperação de senha: serviço de contas inacessível", error instanceof Error ? error.message : error, "tentativa", attempt);
    }
  }
  if (!answered) return { mode: "default" };
  // Não revela se o e-mail tem conta: a tela mostra a mesma mensagem nos dois casos.
  if (!tokenHash) return { mode: "sent" };
  const { render } = await import("@react-email/render");
  const { RecoveryEmail } = await import("./email-templates/recovery");
  const element = React.createElement(RecoveryEmail, {
    siteName: SITE_NAME, siteUrl: SITE_URL, recipient: email,
    confirmationUrl: `${SITE_URL}/reset-password?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`,
  });
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  const { sendSmtp } = await import("./smtp.server");
  try {
    await sendSmtp(config, { to: email, subject: "MutPDV — Crie sua nova senha", html, text });
  } catch (error) {
    console.error("Recuperação de senha: envio do e-mail falhou", error instanceof Error ? error.message : error);
    throw new Error("Não foi possível enviar o e-mail agora. Tente novamente em instantes.");
  }
  return { mode: "sent" };
}
