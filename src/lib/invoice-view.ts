/** Keep the calendar date recorded by the issuer, without shifting its timezone. */
export function invoiceDate(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '—';
}
export function monthRange(month: string): { from?: string; to?: string } {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return {};
  const [year, m] = month.split('-').map(Number);
  if (!year || !m) return {};
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${days}` };
}
export function inInvoicePeriod(date: string, from?: string, to?: string) {
  const day = date.slice(0, 10);
  return (!from || day >= from) && (!to || day <= to);
}
/** Fetch every metadata page; never silently discard invoices after the first page. */
export async function allInvoicePages<T>(read: (start: number, end: number) => Promise<T[]>, size = 500): Promise<T[]> {
  const rows: T[] = [];
  for (let start = 0; ; start += size) {
    const page = await read(start, start + size - 1);
    rows.push(...page);
    if (page.length < size) return rows;
  }
}
export type XmlField = { path: string; value: string };
export type XmlProduct = { line: string; code: string; description: string; unit: string; quantity: string; price: string; total: string; ncm: string; cfop: string };
export type InvoiceParty = { legalName: string; tradeName: string; document: string };
export type InvoiceXml = { fields: XmlField[]; products: XmlProduct[]; issuedAt: string; summary: boolean; issuer: InvoiceParty; recipient: InvoiceParty };
/** Browser-only: invoke after hydration. XML is displayed as text, never injected as HTML. */
export function readInvoiceXml(xml: string): InvoiceXml {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('XML com declaração externa não pode ser exibido.');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Não foi possível organizar o XML. O conteúdo original continua disponível abaixo.');
  const fields: XmlField[] = [];
  function walk(node: Element, path: string) {
    for (const attr of Array.from(node.attributes)) fields.push({ path: `${path}/@${attr.name}`, value: attr.value });
    if (!node.children.length) fields.push({ path, value: node.textContent ?? '' });
    Array.from(node.children).forEach((child, i) => walk(child, `${path}/${child.localName}[${i + 1}]`));
  }
  walk(doc.documentElement, doc.documentElement.localName);
  const text = (node: Element | Document, tag: string) => node.getElementsByTagNameNS('*', tag)[0]?.textContent ?? '';
  const products = Array.from(doc.getElementsByTagNameNS('*', 'det')).map((node): XmlProduct => ({
    line: node.getAttribute('nItem') ?? '', code: text(node, 'cProd'), description: text(node, 'xProd'), unit: text(node, 'uCom'), quantity: text(node, 'qCom'), price: text(node, 'vUnCom'), total: text(node, 'vProd'), ncm: text(node, 'NCM'), cfop: text(node, 'CFOP'),
  }));
  const party = (tag: string): InvoiceParty => {
    const node = doc.getElementsByTagNameNS('*', tag)[0];
    return node ? { legalName: text(node, 'xNome'), tradeName: text(node, 'xFant'), document: text(node, 'CNPJ') || text(node, 'CPF') } : { legalName: '', tradeName: '', document: '' };
  };
  const summary = doc.documentElement.localName === 'resNFe';
  return { fields, products, issuedAt: text(doc, 'dhEmi') || text(doc, 'dEmi'), summary,
    issuer: summary ? { legalName: text(doc, 'xNome'), tradeName: '', document: text(doc, 'CNPJ') || text(doc, 'CPF') } : party('emit'), recipient: party('dest') };
}
