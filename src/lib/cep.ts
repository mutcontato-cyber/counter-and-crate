export type CepAddress = {
  address: string;
  district: string;
  city: string;
  state: string;
  zip: string;
};

export const maskCep = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
};

/** Busca o endereço pelo CEP (ViaCEP). Retorna null se não encontrar. */
export async function lookupCep(value: string): Promise<CepAddress | null> {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 8) return null;
  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    if (data["erro"]) return null;
    return {
      address: String(data["logradouro"] ?? ""),
      district: String(data["bairro"] ?? ""),
      city: String(data["localidade"] ?? ""),
      state: String(data["uf"] ?? ""),
      zip: maskCep(digits),
    };
  } catch {
    return null;
  }
}
