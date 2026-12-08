import type { FiscalStatus } from './fiscal-connector';
export type SefazIssue = { title: string; reason: string; fix: string; impact: string };
export type SefazSituation = { level: 'ok' | 'warning' | 'disconnected'; title: string; issues: SefazIssue[] };
const DAY = 86400000;
const d = (t: number) => new Date(t).toLocaleDateString('pt-BR');
export function sefazSituation(status: FiscalStatus | undefined, error: string | null, now = Date.now()): SefazSituation {
  if (error) return { level: 'warning', title: 'Com pendência', issues: [{
    title: 'Não foi possível verificar a situação',
    reason: `O sistema tentou falar com o conector da SEFAZ e recebeu esta resposta: ${error}`,
    fix: 'Aguarde alguns minutos e abra esta janela de novo. Se continuar, confira se o servidor (VPS) está ligado e com internet.',
    impact: 'Enquanto isso, a busca automática de notas pode não acontecer. As notas já importadas e o restante do sistema continuam funcionando normalmente.',
  }] };
  if (!status?.configured) return { level: 'disconnected', title: 'Não conectado', issues: [{
    title: 'Conector fiscal não configurado',
    reason: 'O serviço que conversa com a SEFAZ ainda não foi ligado ao sistema.',
    fix: 'É preciso concluir a instalação do conector no servidor. Peça ajuda aqui no chat para finalizar.',
    impact: 'Nenhuma nota é buscada na SEFAZ e não há envio de Ciência da Emissão. Só é possível importar notas manualmente pelo arquivo XML.',
  }] };
  if (!status.registered) return { level: 'disconnected', title: 'Não conectado', issues: [{
    title: 'Certificado digital A1 não enviado',
    reason: 'A SEFAZ só libera as notas da empresa para quem apresenta o certificado digital A1 dela.',
    fix: 'Vá em Notas fiscais de entrada → Conexão direta com a SEFAZ, escolha o arquivo do certificado (.pfx), digite a senha e clique em Salvar A1 com segurança.',
    impact: 'Sem o certificado, as notas emitidas contra a sua empresa não chegam sozinhas: você precisa importar o XML de cada nota manualmente.',
  }] };
  const issues: SefazIssue[] = [];
  const valid = status.validUntil ? new Date(status.validUntil).getTime() : NaN;
  if (!Number.isNaN(valid)) {
    if (valid <= now) issues.push({
      title: 'Certificado A1 vencido',
      reason: `O certificado digital venceu em ${d(valid)}. A SEFAZ não aceita certificado vencido.`,
      fix: 'Renove o certificado A1 com sua certificadora (ou contador) e envie o novo arquivo em Notas fiscais de entrada → Conexão direta com a SEFAZ.',
      impact: 'A busca automática de notas e o envio de Ciência ou de problemas com a nota param de funcionar até o novo certificado ser enviado.',
    });
    else if (valid - now <= 30 * DAY) issues.push({
      title: 'Certificado A1 perto de vencer',
      reason: `O certificado digital vence em ${d(valid)} (faltam ${Math.ceil((valid - now) / DAY)} dia(s)).`,
      fix: 'Providencie a renovação antes da data e envie o novo arquivo em Notas fiscais de entrada → Conexão direta com a SEFAZ.',
      impact: 'Por enquanto tudo funciona. Se vencer, a busca de notas e os envios para a SEFAZ param.',
    });
  }
  if (status.pending) issues.push({
    title: `${status.pending} nota(s) pendente(s) para receber`,
    reason: 'Existem notas que a SEFAZ avisou, mas que ainda não terminaram de ser baixadas.',
    fix: 'Não precisa fazer nada: o sistema continua buscando sozinho, respeitando o intervalo exigido pela SEFAZ. Se quiser, use Buscar notas na SEFAZ mais tarde.',
    impact: 'Essas notas ainda não aparecem completas e não podem dar entrada no estoque até chegarem.',
  });
  if (status.summaries) issues.push({
    title: `${status.summaries} nota(s) aguardando o XML completo`,
    reason: 'A SEFAZ enviou só o resumo dessas notas (fornecedor, valor e data). O arquivo completo, com os produtos, só é liberado depois que a Ciência da Emissão é registrada e a SEFAZ processa o pedido.',
    fix: 'O sistema envia a Ciência sozinho e busca o XML nas próximas consultas, o que pode levar algumas horas. Se demorar mais de um dia, abra Notas fiscais de entrada e veja se alguma nota está em amarelo (precisa de atenção). Se a nota tiver mais de 90 dias, peça o XML ao fornecedor e importe manualmente.',
    impact: 'Enquanto o XML não chega, não dá para ver os produtos, fazer a conferência nem dar entrada no estoque dessas notas. Vendas, caixa e o restante do sistema não são afetados.',
  });
  for (const e of status.errors ?? []) issues.push({
    title: 'Aviso do conector',
    reason: e,
    fix: 'Tente novamente mais tarde em Notas fiscais de entrada → Buscar notas na SEFAZ. Se o aviso continuar, envie esta mensagem aqui no chat.',
    impact: 'Pode atrasar a chegada de novas notas. O restante do sistema funciona normalmente.',
  });
  return issues.length ? { level: 'warning', title: 'Com pendência', issues } : { level: 'ok', title: 'OK', issues: [] };
}
