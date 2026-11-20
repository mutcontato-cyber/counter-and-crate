export const TAX_SOURCE = "https://dfe-portal.svrs.rs.gov.br/Cff/ClassificacaoTributaria";
export type TaxClassification = { code: string; cst: string; description: string; cstDescription: string; reductionCbs: number; reductionIbs: number };

export function parseTaxClassifications(html: string, date = new Date().toISOString().slice(0, 10)): TaxClassification[] {
  const start = /(?:var|const|let) dadosOriginais\s*=\s*/.exec(html);
  if (!start) throw new Error("Tabela oficial de classificação indisponível.");
  const tail = html.slice(start.index + start[0].length);
  let depth = 0; let quoted = false; let escaped = false; let end = -1;
  for (let i = 0; i < tail.length; i++) {
    const char = tail[i];
    if (quoted) { if (escaped) escaped = false; else if (char === "\\") escaped = true; else if (char === '"') quoted = false; continue; }
    if (char === '"') { quoted = true; continue; }
    if (char === "[" || char === "{") depth++;
    if (char === "]" || char === "}") { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  if (end < 0) throw new Error("Tabela oficial de classificação inválida.");
  const groups = JSON.parse(tail.slice(0, end));
  if (!Array.isArray(groups)) throw new Error("Tabela oficial de classificação inválida.");
  const active = (row: Record<string, unknown>) => (!row['DthIniVig'] || String(row['DthIniVig']).slice(0, 10) <= date) && (!row['DthFimVig'] || String(row['DthFimVig']).slice(0, 10) >= date);
  const entries: TaxClassification[] = [];
  for (const group of groups) {
    if (!active(group) || !Array.isArray(group.ClassificacoesTributarias)) continue;
    for (const row of group.ClassificacoesTributarias) {
      if (!active(row) || typeof row.CodClassTrib !== "string" || !/^\d{6}$/.test(row.CodClassTrib)) continue;
      entries.push({ code: row.CodClassTrib, cst: String(group.Cst), description: String(row.NomeClassTrib ?? row.NomeReduzido), cstDescription: String(group.NomeCst), reductionCbs: Number(row.PercRedCbs ?? 0), reductionIbs: Number(row.PercRedIbs ?? 0) });
    }
  }
  if (!entries.length) throw new Error("Tabela oficial de classificação vazia.");
  return entries;
}

export function searchTaxClassifications(entries: TaxClassification[], query: string) {
  const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const words = normalize(query.trim()).split(/\s+/);
  return entries.filter((entry) => words.every((word) => normalize(`${entry.code} ${entry.cst} ${entry.description} ${entry.cstDescription}`).includes(word))).slice(0, 30);
}

export function parseTaxRate(value: string): number | null {
  if (!value.trim()) return null;
  const number = Number(value.replace(",", "."));
  if (!Number.isFinite(number) || number < 0 || number > 100) throw new Error("Alíquota deve estar entre 0 e 100%.");
  return number;
}