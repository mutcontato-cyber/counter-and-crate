// Pure helpers for incoming NF-e (mirrors check_invoice_item / approve_invoice_entry in the database).
export const CHECK_LABELS: Record<string, string> = {
  pendente: "Não conferido",
  ok: "Correto",
  falta: "Quantidade inferior",
  sobra: "Quantidade superior",
  produto_diferente: "Produto diferente",
  danificado: "Danificado",
  vencido: "Vencido",
  nao_chegou: "Não chegou",
};
export const FISCAL_LABELS: Record<string, string> = {
  autorizada_xml: "Autorizada (protocolo no XML)",
  sem_protocolo: "Sem protocolo no XML",
  nao_consultada: "Não consultada",
};
export const CONF_LABELS: Record<string, string> = {
  nao_iniciada: "Aguardando conferência",
  em_andamento: "Em conferência",
  concluida: "Conferida sem divergências",
  divergente: "Conferida com divergências",
};
export const STOCK_LABELS: Record<string, string> = {
  pendente: "Entrada pendente",
  bloqueada: "Entrada bloqueada",
  integral: "Entrada integral",
  parcial: "Entrada parcial",
};

/** Status the database records for a checked line ("ok" turns into falta/sobra when quantities differ). */
export function lineStatus(invoiced: number, received: number, chosen: string): string {
  if (chosen === "nao_chegou") return "nao_chegou";
  if (chosen !== "ok") return chosen;
  if (received < invoiced) return "falta";
  if (received > invoiced) return "sobra";
  return "ok";
}

/** Quantity (in invoice units) that a line adds to stock for each approval mode. */
export function entryQty(mode: "integral" | "parcial", invoiced: number, received: number | null, status: string): number {
  if (mode === "integral" || status === "ok" || status === "sobra") return invoiced;
  if (status === "falta") return received ?? 0;
  return 0;
}

export function fiscalLabel(s: string) {
  return FISCAL_LABELS[s] ?? (s.startsWith("protocolo_") ? `Protocolo ${s.slice(10)} no XML` : s);
}
