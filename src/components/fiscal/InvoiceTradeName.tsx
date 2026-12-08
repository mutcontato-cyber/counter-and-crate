import { useHydrated } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { lookupTradeName, publicCnpj } from '@/lib/public-cnpj';
import { Button } from '@/components/ui/button';

export function InvoiceTradeName({ document, tradeName = '' }: { document: string; tradeName?: string }) {
  const hydrated = useHydrated();
  const original = tradeName.trim();
  const cnpj = publicCnpj(document);
  const query = useQuery({
    queryKey: ['public_cnpj_trade_name', cnpj],
    queryFn: ({ signal }) => lookupTradeName(cnpj!, signal),
    enabled: hydrated && !original && !!cnpj,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  if (original) return <span>{original}</span>;
  if (!cnpj) return <span>Não informado na nota. Consulta pública disponível apenas para CNPJ.</span>;
  if (!hydrated || query.isPending) return <span role="status">Consultando nome fantasia pelo CNPJ…</span>;
  if (query.isError) return <span className="block space-y-1"><span className="block">Consulta pública de CNPJ indisponível no momento.</span><Button size="sm" variant="outline" onClick={() => { void query.refetch(); }}>Tentar consultar CNPJ novamente</Button></span>;
  return <span><span className="break-words">{query.data || 'Nome fantasia não informado no cadastro público deste CNPJ.'}</span><span className="block text-xs font-normal text-muted-foreground">Fonte: consulta pública de CNPJ via BrasilAPI. Cadastro atual; não altera o XML da nota.</span></span>;
}