import { useHydrated } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { lookupTradeName, publicCnpj } from '@/lib/public-cnpj';

/** Nome fantasia primeiro (da nota ou do CNPJ público), razão social abaixo. */
export function SupplierName({ document, legalName, tradeName = '' }: { document: string; legalName: string; tradeName?: string }) {
  const hydrated = useHydrated();
  const original = tradeName.trim();
  const cnpj = publicCnpj(document);
  const query = useQuery({
    queryKey: ['public_cnpj_trade_name', cnpj],
    queryFn: ({ signal }) => lookupTradeName(cnpj!, signal),
    enabled: hydrated && !original && !!cnpj,
    staleTime: 24 * 60 * 60 * 1000, gcTime: 24 * 60 * 60 * 1000, retry: false, refetchOnWindowFocus: false,
  });
  const fantasy = original || query.data || '';
  const legal = legalName.trim();
  return <span className="block min-w-0">
    <span className="block break-words font-semibold text-foreground">{fantasy || legal || 'Fornecedor não informado'}</span>
    {fantasy && legal && fantasy.toLowerCase() !== legal.toLowerCase() && <span className="block break-words text-xs text-muted-foreground">{legal}</span>}
    {!fantasy && hydrated && query.isFetching && <span className="block text-xs text-muted-foreground">Buscando nome fantasia…</span>}
    <span className="block text-xs text-muted-foreground">{document || '—'}</span>
  </span>;
}
