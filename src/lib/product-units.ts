/** Unidades de compra e venda oferecidas no cadastro de produto. */
export const PRODUCT_UNITS = [
  { code: "UN", label: "Unidade" },
  { code: "KG", label: "Quilograma" },
  { code: "G", label: "Grama" },
  { code: "TON", label: "Tonelada" },
  { code: "CX", label: "Caixa" },
  { code: "PCT", label: "Pacote" },
  { code: "FD", label: "Fardo" },
  { code: "SC", label: "Saco" },
  { code: "LT", label: "Litro" },
  { code: "ML", label: "Mililitro" },
  { code: "GF", label: "Garrafa" },
  { code: "LA", label: "Lata" },
  { code: "PT", label: "Pote" },
  { code: "FR", label: "Frasco" },
  { code: "BD", label: "Balde" },
  { code: "TB", label: "Tubo" },
  { code: "BIS", label: "Bisnaga" },
  { code: "AMP", label: "Ampola" },
  { code: "CAP", label: "Cápsula" },
  { code: "COMP", label: "Comprimido" },
  { code: "ENV", label: "Envelope" },
  { code: "PC", label: "Peça" },
  { code: "PAR", label: "Par" },
  { code: "DZ", label: "Dúzia" },
  { code: "CJ", label: "Conjunto" },
  { code: "KIT", label: "Kit" },
  { code: "JG", label: "Jogo" },
  { code: "RL", label: "Rolo" },
  { code: "FL", label: "Folha" },
  { code: "M", label: "Metro" },
  { code: "CM", label: "Centímetro" },
  { code: "MM", label: "Milímetro" },
  { code: "M2", label: "Metro quadrado" },
  { code: "M3", label: "Metro cúbico" },
  { code: "HR", label: "Hora" },
  { code: "SERV", label: "Serviço" },
] as const;

export function isWeightUnit(unit: string): boolean {
  return ["KG", "G", "TON"].includes(unit.toUpperCase());
}

export function unitLabel(unit: string): string {
  const found = PRODUCT_UNITS.find((item) => item.code === unit.toUpperCase());
  return found ? `${found.code} — ${found.label}` : unit;
}
