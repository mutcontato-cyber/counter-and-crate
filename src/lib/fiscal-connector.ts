export const FISCAL_UFS = [['11','RO'],['12','AC'],['13','AM'],['14','RR'],['15','PA'],['16','AP'],['17','TO'],['21','MA'],['22','PI'],['23','CE'],['24','RN'],['25','PB'],['26','PE'],['27','AL'],['28','SE'],['29','BA'],['31','MG'],['32','ES'],['33','RJ'],['35','SP'],['41','PR'],['42','SC'],['43','RS'],['50','MS'],['51','MT'],['52','GO'],['53','DF']] as const;
export function fiscalActionAllowed(action: string, owner: boolean, manager: boolean) {
  return ['certificate','delete','science','recipient_event','cadastro','csc','nfce_test'].includes(action) ? owner : owner || manager;
}
export type FiscalScience = { state: 'sending'|'accepted'|'unlinked'|'duplicate'|'rejected'|'uncertain'; code?: string; protocol?: string; approvedAt?: number };
export type FiscalRecipientEvent = FiscalScience & { eventType: '210220'|'210240'; justification?: string };
export type FiscalSummary = { accessKey: string; issuer: string; issuerCnpj: string; issuedAt: string; amount: string; invoiceStatus: string; science?: FiscalScience };
export type FiscalStatus = { configured: boolean; registered: boolean; cscId?: string; cscUpdatedAt?: number; nfce?: FiscalNfce; validUntil?: string; nextAt?: number; nsu?: string; summaries?: number; pending?: number; imported?: number; errors?: string[]; summaryRows?: FiscalSummary[]; nextCursor?: string; manifestation?: FiscalScience; eventEligible?: boolean; eventHistory?: FiscalRecipientEvent[]; recipientEvent?: FiscalRecipientEvent; cadastro?: FiscalCadastro };
export type FiscalCadastroRow = { ie: string|null; uf: string|null; situacao: string|null; credNFe: string|null; credCTe: string|null; nome: string|null; fantasia: string|null; regime: string|null; cnae: string|null; inicio: string|null; ultimaSituacao: string|null; baixa: string|null; ieUnica: string|null; ieAtual: string|null };
export type FiscalCadastro = { supported: boolean; uf: string; checkedAt?: string; cStat?: string|null; motivo?: string|null; registros?: FiscalCadastroRow[] };
export function recipientEventLabel(eventType: string) { return eventType==='210220' ? 'Desconhecimento da Operação' : 'Operação não Realizada'; }
export function recipientEventMessage(event: FiscalRecipientEvent) {
  const label=recipientEventLabel(event.eventType);
  if(event.state==='accepted')return `${label} registrada e vinculada à nota pela SEFAZ. Isso não cancela a NF-e do fornecedor.`;
  if(event.state==='unlinked')return `${label} registrada, mas ainda não vinculada à nota pela SEFAZ. Isso não cancela a NF-e do fornecedor.`;
  if(event.state==='rejected')return `A SEFAZ recusou ${label}${event.code?` (código ${event.code})`:''}. A nota não foi cancelada.`;
  if(event.state==='duplicate')return 'A SEFAZ informou duplicidade. Não foi comprovado o registro desta tentativa; confira a nota com seu contador.';
  return 'Resultado ainda não confirmado. O evento pode ter sido recebido pela SEFAZ; não reenvie nem escolha outra declaração antes de verificar.';
}
export function scienceMessage(result: FiscalScience) {
  if(result.state==='accepted')return 'Ciência registrada na SEFAZ. Aguarde a liberação do XML e o próximo horário de consulta.';
  if(result.state==='unlinked')return 'Ciência registrada, mas ainda não vinculada à nota pela SEFAZ. O XML ainda pode não estar disponível.';
  if(result.state==='duplicate')return 'A SEFAZ informou que já existe um evento. Ainda não foi possível comprovar a vinculação; verifique a nota antes de tentar novamente.';
  if(result.state==='rejected')return `A SEFAZ recusou a ciência${result.code?` (código ${result.code})`:''}. Nenhuma confirmação de compra foi enviada.`;
  if(result.state==='sending')return 'Envio em andamento ou aguardando verificação. Não há confirmação de registro na SEFAZ.';
  return 'Não foi possível confirmar o resultado do envio. A ciência pode ter sido recebida; verifique a nota antes de autorizar nova tentativa.';
}

export type FiscalNfce = { number: number; accessKey: string; total: string; qrCode: string; state: 'sending'|'authorized'|'rejected'|'denied'|'uncertain'; code?: string|null; message?: string|null; protocol?: string|null };
export function nfceMessage(n: FiscalNfce) {
  if (n.state === 'authorized') return `NFC-e nº ${n.number} autorizada pela SEFAZ (protocolo ${n.protocol}).`;
  if (n.state === 'rejected') return `A SEFAZ recusou a NFC-e (código ${n.code ?? '—'}): ${n.message ?? 'sem motivo informado'}.`;
  if (n.state === 'denied') return `A SEFAZ denegou a NFC-e (código ${n.code ?? '—'}): ${n.message ?? ''}.`;
  return 'Não foi possível confirmar o resultado com a SEFAZ. Não emita de novo esta venda antes de conferir.';
}
