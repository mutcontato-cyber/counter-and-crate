export const NCM_SOURCE = "https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json";

export type NcmEntry = { code: string; description: string };
export type NcmCatalog = { updatedAt: string; entries: NcmEntry[] };
type OfficialRow = { Codigo: string; Descricao: string };

function cleanDescription(value: string) {
  return value.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/^[-\s]+/, "").trim();
}

export function parseNcmCatalog(payload: unknown): NcmCatalog {
  if (!payload || typeof payload !== "object" || !("Nomenclaturas" in payload) || !Array.isArray(payload.Nomenclaturas)) {
    throw new Error("A fonte oficial de NCM retornou dados inválidos.");
  }
  const rows: OfficialRow[] = payload.Nomenclaturas.filter((row): row is OfficialRow =>
    row && typeof row.Codigo === "string" && typeof row.Descricao === "string");
  const parents = new Map<string, string>();
  const entries: NcmEntry[] = [];
  for (const row of rows) {
    const code = row.Codigo.replace(/\D/g, "");
    const description = cleanDescription(row.Descricao);
    if (code.length < 8) { parents.set(code, description); continue; }
    if (code.length !== 8) continue;
    const hierarchy = [...parents].filter(([parent]) => code.startsWith(parent)).sort(([a], [b]) => a.length - b.length).map(([, text]) => text);
    entries.push({ code, description: [...new Set([...hierarchy, description])].join(" › ") });
  }
  if (!entries.length) throw new Error("A fonte oficial de NCM está vazia.");
  return { entries, updatedAt: "Data_Ultima_Atualizacao_NCM" in payload ? String(payload.Data_Ultima_Atualizacao_NCM) : "" };
}

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function searchNcm(catalog: NcmCatalog, query: string): NcmEntry[] {
  const text = normalize(query.trim());
  if (text.length < 2) return [];
  const numeric = /^[\d.\s]+$/.test(text);
  const code = text.replace(/\D/g, "");
  const words = text.split(/\s+/);
  return catalog.entries.filter((entry) => numeric ? entry.code.startsWith(code) : words.every((word) => normalize(entry.description).includes(word)))
    .sort((a, b) => Number(b.code === code) - Number(a.code === code) || a.code.localeCompare(b.code)).slice(0, 20);
}