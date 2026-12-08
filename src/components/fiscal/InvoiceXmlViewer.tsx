import { useEffect, useState } from 'react';
import { invoiceDate, readInvoiceXml, type InvoiceXml } from '@/lib/invoice-view';
import { brl, qty } from '@/lib/format';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { InvoiceParties } from './InvoiceIdentity';

export function InvoiceXmlViewer({ xml }: { xml: string }) {
  const [parsed, setParsed] = useState<InvoiceXml | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setParsed(null); setError('');
    try { setParsed(readInvoiceXml(xml)); } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível organizar o XML.'); }
  }, [xml]);
  return <section aria-label="Leitura do XML" className="min-w-0 space-y-4">
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {parsed && <>
      <InvoiceParties issuer={parsed.issuer} recipient={parsed.recipient} summary={parsed.summary} />
      <p className="font-medium">Data de emissão no XML: {invoiceDate(parsed.issuedAt)}</p>
      {parsed.issuedAt && <p className="break-all text-xs text-muted-foreground">Data e horário originais: {parsed.issuedAt}</p>}
      <h3 className="font-semibold">Produtos no XML ({parsed.products.length})</h3>
      {parsed.summary ? <p className="text-sm text-muted-foreground">Este é um resumo da SEFAZ, sem produtos. Os produtos e demais informações aparecem somente no XML completo, após sua liberação.</p> : parsed.products.length ? <Table>
        <TableHeader><TableRow><TableHead>Item</TableHead><TableHead>Produto</TableHead><TableHead>NCM / CFOP</TableHead><TableHead>Quantidade</TableHead><TableHead>Unitário</TableHead><TableHead>Total</TableHead></TableRow></TableHeader>
        <TableBody>{parsed.products.map((p, i) => <TableRow key={`${p.line}-${i}`}><TableCell>{p.line}</TableCell><TableCell className="min-w-48">{p.description}<span className="block text-xs text-muted-foreground">Código: {p.code}</span></TableCell><TableCell>{p.ncm} / {p.cfop}</TableCell><TableCell>{qty(Number(p.quantity))} {p.unit}</TableCell><TableCell>{brl(Number(p.price))}</TableCell><TableCell>{brl(Number(p.total))}</TableCell></TableRow>)}</TableBody>
      </Table> : <p className="text-sm text-muted-foreground">Nenhum produto encontrado neste XML.</p>}
      <details className="rounded-md border border-border p-3"><summary className="cursor-pointer font-medium">Todos os campos do XML ({parsed.fields.length})</summary><p className="my-2 text-xs text-muted-foreground">Inclui identificação, emitente, destinatário, produtos, impostos, transporte, cobrança, informações adicionais e protocolo, quando presentes no arquivo.</p><dl className="max-h-96 space-y-2 overflow-auto">{parsed.fields.map((f, i) => <div key={i} className="border-b border-border py-2"><dt className="break-all font-mono text-xs text-muted-foreground">{f.path}</dt><dd className="whitespace-pre-wrap break-all text-sm">{f.value || '—'}</dd></div>)}</dl></details>
    </>}
    <details className="rounded-md border border-border p-3"><summary className="cursor-pointer font-medium">Ler XML completo</summary><p className="my-2 text-xs text-muted-foreground">Conteúdo original, sem alterações ou cortes.</p><pre aria-label="XML completo original" className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{xml}</pre></details>
  </section>;
}
