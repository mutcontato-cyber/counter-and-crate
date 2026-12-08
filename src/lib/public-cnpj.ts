/** Public registration is complementary information, never fiscal XML content. */
export function publicCnpj(document: string): string | null {
  const cnpj = document.replace(/[.\/\-\s]/g, '').toUpperCase();
  return /^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj) ? cnpj : null;
}

export async function lookupTradeName(cnpj: string, signal?: AbortSignal): Promise<string | null> {
  if (publicCnpj(cnpj) !== cnpj) throw new Error('CNPJ inválido para consulta pública.');
  const timeout = AbortSignal.timeout(8000);
  const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Consulta pública de CNPJ indisponível.');
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object' || !('cnpj' in result) || typeof result.cnpj !== 'string' || publicCnpj(result.cnpj) !== cnpj) {
    throw new Error('Não foi possível confirmar o CNPJ consultado.');
  }
  return 'nome_fantasia' in result && typeof result.nome_fantasia === 'string' ? result.nome_fantasia.trim() || null : null;
}