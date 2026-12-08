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
  const cad = status.cadastro;
  if (cad && !cad.supported) issues.push({
    title: 'Consulta de cadastro indisponível para o seu estado',
    reason: 'A consulta automática da situação cadastral foi feita para a SEFAZ de Goiás. O estado da empresa usa outro serviço.',
    fix: 'Peça aqui no chat para incluir o serviço do seu estado.',
    impact: 'A busca de notas continua funcionando; apenas a situação cadastral não é mostrada aqui.',
  });
  if (cad?.supported) {
    const regs = cad.registros ?? [];
    if (!['111', '112'].includes(cad.cStat ?? '') || !regs.length) issues.push({
      title: 'A SEFAZ não retornou o cadastro da empresa',
      reason: `Resposta da SEFAZ: ${cad.cStat ?? '—'} – ${cad.motivo ?? 'sem descrição'}.`,
      fix: 'Confira se o CNPJ da empresa está correto e se há Inscrição Estadual ativa em Goiás. Se estiver tudo certo, procure seu contador para verificar o cadastro na SEFAZ.',
      impact: 'Sem cadastro ativo no estado, a empresa pode ficar impedida de emitir NF-e/NFC-e e fornecedores podem ter notas rejeitadas.',
    });
    for (const r of regs) {
      const ie = r.ie ? `IE ${r.ie}` : 'a inscrição estadual';
      if (r.baixa) issues.push({
        title: `Inscrição estadual baixada (${ie})`,
        reason: `A SEFAZ registra baixa da inscrição em ${r.baixa}.`,
        fix: 'Procure seu contador para reativar a inscrição ou atualizar o cadastro da empresa no sistema.',
        impact: 'Com a inscrição baixada a empresa não pode emitir notas fiscais por ela e pode receber notas rejeitadas.',
      });
      else if (r.situacao === '0') issues.push({
        title: `Empresa não habilitada na SEFAZ (${ie})`,
        reason: `A situação cadastral está como NÃO HABILITADO${r.ultimaSituacao ? ` desde ${r.ultimaSituacao}` : ''}. Isso costuma acontecer por suspensão, pendência de declarações (EFD, DIEF), débitos ou dados cadastrais desatualizados.`,
        fix: 'Consulte o contador ou o portal da SEFAZ-GO (Pendências do contribuinte) para saber o motivo exato e regularizar. Depois da regularização, esta tela volta a ficar OK na próxima verificação.',
        impact: 'Enquanto não estiver habilitada, a empresa não consegue emitir NF-e/NFC-e, fornecedores podem ter as notas para você recusadas e pode haver bloqueio de crédito de ICMS.',
      });
      if (!r.baixa && r.situacao !== '0' && r.credNFe === '0') issues.push({
        title: `Não credenciada para NF-e (${ie})`,
        reason: 'A SEFAZ informa que esta inscrição não está credenciada para emitir NF-e.',
        fix: 'Solicite o credenciamento para emissão de NF-e/NFC-e na SEFAZ-GO, normalmente feito pelo contador.',
        impact: 'Não será possível emitir NF-e/NFC-e por esta inscrição. Receber notas de fornecedores continua funcionando.',
      });
    }
  }
  for (const e of status.errors ?? []) issues.push({
    title: 'Aviso do conector',
    reason: e,
    fix: 'Tente novamente mais tarde em Notas fiscais de entrada → Buscar notas na SEFAZ. Se o aviso continuar, envie esta mensagem aqui no chat.',
    impact: 'Pode atrasar a chegada de novas notas. O restante do sistema funciona normalmente.',
  });
  return issues.length ? { level: 'warning', title: 'Com pendência', issues } : { level: 'ok', title: 'OK', issues: [] };
}
