import { useEffect, useState } from 'react';
import { readInvoiceXml, type InvoiceParty, type InvoiceXml } from '@/lib/invoice-view';
import { InvoiceTradeName } from './InvoiceTradeName';

export function InvoiceParties({ issuer, recipient, summary }: Pick<InvoiceXml, 'issuer' | 'recipient' | 'summary'>) {
  const parties: [string, InvoiceParty][] = summary ? [['Emitente / fornecedor', issuer]] : [['Emitente / fornecedor', issuer], ['Destinatário', recipient]];
  return <section aria-label="Identificação das empresas" className="grid min-w-0 gap-3 sm:grid-cols-2">
    {parties.map(([title, party]) => <div key={title} className="min-w-0 rounded-md border border-border p-3">
      <h3 className="mb-2 font-semibold">{title}</h3>
      <dl className="space-y-2 text-sm">
        <div><dt className="text-muted-foreground">Nome fantasia</dt><dd className="break-words font-medium"><InvoiceTradeName document={party.document} tradeName={party.tradeName} /></dd></div>
        <div><dt className="text-muted-foreground">Razão social</dt><dd className="break-words font-medium">{party.legalName || 'Não informada no XML'}</dd></div>
        <div><dt className="text-muted-foreground">CNPJ / CPF</dt><dd className="break-all">{party.document || 'Não informado no XML'}</dd></div>
      </dl>
    </div>)}
  </section>;
}

export function InvoiceIdentity({ xml }: { xml: string }) {
  const [parsed, setParsed] = useState<InvoiceXml | null>(null);
  useEffect(() => {
    setParsed(null);
    try { setParsed(readInvoiceXml(xml)); } catch { /* The XML viewer displays parsing errors and the original source. */ }
  }, [xml]);
  return parsed ? <InvoiceParties issuer={parsed.issuer} recipient={parsed.recipient} summary={parsed.summary} /> : null;
}