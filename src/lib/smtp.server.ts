import { connect } from "node:tls";
import { randomUUID } from "node:crypto";
import { buildMessage } from "./smtp-message";

export type SmtpConfig = { host: string; port: number; user: string; password: string; fromName: string };

/** Envio direto pelo servidor de e-mail da empresa, com conexão criptografada do começo ao fim. */
export async function sendSmtp(config: SmtpConfig, mail: { to: string; subject: string; html: string; text: string }): Promise<void> {
  const domain = config.user.split("@")[1] ?? "localhost";
  const message = buildMessage({
    fromName: config.fromName, fromAddress: config.user, to: mail.to, subject: mail.subject, html: mail.html, text: mail.text,
    messageId: `${randomUUID()}@${domain}`, date: new Date(), boundary: `mutpdv-${randomUUID()}`,
  });
  const socket = connect({ host: config.host, port: config.port, servername: config.host });
  socket.setEncoding("utf8");
  socket.setTimeout(20000, () => socket.destroy(new Error("Tempo esgotado no servidor de e-mail")));
  let buffer = "";
  let failure: Error | null = null;
  let wake: (() => void) | null = null;
  socket.on("data", (chunk: string) => { buffer += chunk; wake?.(); });
  socket.on("error", (error: Error) => { failure = error; wake?.(); });
  socket.on("close", () => { failure ??= new Error("Conexão encerrada pelo servidor de e-mail"); wake?.(); });

  async function reply(expected: number): Promise<void> {
    while (true) {
      const lines = buffer.split("\r\n");
      const last = lines.findIndex((line) => /^\d{3} /.test(line));
      if (last >= 0 && last < lines.length - 1) {
        buffer = lines.slice(last + 1).join("\r\n");
        const code = Number((lines[last] ?? "").slice(0, 3));
        if (code !== expected) throw new Error(`Servidor de e-mail respondeu ${code}`);
        return;
      }
      if (failure) throw failure;
      await new Promise<void>((resolve) => { wake = resolve; });
      wake = null;
    }
  }
  async function send(line: string, expected: number): Promise<void> {
    socket.write(`${line}\r\n`);
    await reply(expected);
  }
  try {
    await reply(220);
    await send(`EHLO ${domain}`, 250);
    await send("AUTH LOGIN", 334);
    await send(Buffer.from(config.user).toString("base64"), 334);
    await send(Buffer.from(config.password).toString("base64"), 235);
    await send(`MAIL FROM:<${config.user}>`, 250);
    await send(`RCPT TO:<${mail.to}>`, 250);
    await send("DATA", 354);
    await send(`${message}\r\n.`, 250);
    socket.write("QUIT\r\n");
  } finally {
    socket.end();
  }
}
