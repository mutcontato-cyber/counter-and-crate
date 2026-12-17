export type MailParts = { fromName: string; fromAddress: string; to: string; subject: string; html: string; text: string; messageId: string; date: Date; boundary: string };

function base64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw);
}
const header = (value: string) => `=?UTF-8?B?${base64Utf8(value)}?=`;
const wrapped = (value: string) => (base64Utf8(value).match(/.{1,76}/g) ?? []).join("\r\n");

/** Endereços vêm validados; a checagem aqui impede cabeçalhos injetados por quebra de linha. */
export function safeAddress(value: string): boolean {
  return /^[^\s<>"',;:\\]+@[^\s<>"',;:\\@]+\.[^\s<>"',;:\\@]+$/.test(value) && value.length <= 254;
}

export function buildMessage(mail: MailParts): string {
  if (!safeAddress(mail.to) || !safeAddress(mail.fromAddress)) throw new Error("Endereço de e-mail inválido");
  return [
    `From: ${header(mail.fromName)} <${mail.fromAddress}>`,
    `To: <${mail.to}>`,
    `Subject: ${header(mail.subject)}`,
    `Date: ${mail.date.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${mail.messageId}>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${mail.boundary}"`,
    "",
    `--${mail.boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapped(mail.text),
    `--${mail.boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapped(mail.html),
    `--${mail.boundary}--`,
    "",
  ].join("\r\n");
}
