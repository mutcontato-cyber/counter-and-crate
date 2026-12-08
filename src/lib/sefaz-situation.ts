import type { FiscalStatus } from './fiscal-connector';
export type SefazSituation = { level: 'ok' | 'warning' | 'disconnected'; title: string; issues: string[] };
const DAY = 86400000;
export function sefazSituation(status: FiscalStatus | undefined, error: string | null, now = Date.now()): SefazSituation {
  if (error) return { level: 'warning', title: 'Com pendência', issues: [error] };
  if (!status?.configured) return { level: 'disconnected', title: 'Não conectado', issues: ['O conector fiscal não está configurado.'] };
  if (!status.registered) return { level: 'disconnected', title: 'Não conectado', issues: ['Nenhum certificado digital A1 foi enviado.'] };
  const issues: string[] = [];
  const valid = status.validUntil ? new Date(status.validUntil).getTime() : NaN;
  if (!Number.isNaN(valid)) {
    if (valid <= now) issues.push(`O certificado A1 venceu em ${new Date(valid).toLocaleDateString('pt-BR')}.`);
    else if (valid - now <= 30 * DAY) issues.push(`O certificado A1 vence em ${new Date(valid).toLocaleDateString('pt-BR')}.`);
  }
  if (status.pending) issues.push(`${status.pending} nota(s) pendente(s) para receber.`);
  if (status.summaries) issues.push(`${status.summaries} nota(s) aguardando o XML completo.`);
  for (const e of status.errors ?? []) issues.push(e);
  return issues.length ? { level: 'warning', title: 'Com pendência', issues } : { level: 'ok', title: 'OK', issues: [] };
}
