import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InvoiceTradeName } from './InvoiceTradeName';

vi.mock('@tanstack/react-router', () => ({ useHydrated: () => true }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function mount(document: string, tradeName?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><InvoiceTradeName document={document} {...(tradeName ? { tradeName } : {})} /></QueryClientProvider>);
}
describe('Nome fantasia complementar nos detalhes', () => {
  it('prefere o nome do XML sem realizar consulta pública', () => {
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    mount('19131243000197', 'Nome original');
    expect(screen.getByText('Nome original')).toBeVisible();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('não consulta documentos de pessoa física', () => {
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    mount('12345678900');
    expect(screen.getByText('Não informado na nota. Consulta pública disponível apenas para CNPJ.')).toBeVisible();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('permite nova consulta após indisponibilidade e identifica a fonte', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(new Response(JSON.stringify({ cnpj: '19131243000197', nome_fantasia: 'Nome público' })));
    vi.stubGlobal('fetch', fetcher);
    mount('19.131.243/0001-97');
    expect(await screen.findByText('Consulta pública de CNPJ indisponível no momento.')).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar consultar CNPJ novamente' }));
    expect(await screen.findByText('Nome público')).toBeVisible();
    expect(screen.getByText('Fonte: consulta pública de CNPJ via BrasilAPI. Cadastro atual; não altera o XML da nota.')).toBeVisible();
  });
});