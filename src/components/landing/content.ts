import painel from "@/assets/lp-painel.webp.asset.json";
import pdv from "@/assets/lp-pdv.webp.asset.json";
import pdvPagamento from "@/assets/lp-pdv-pagamento.webp.asset.json";
import pdvMonitor from "@/assets/lp-pdv-monitor.webp.asset.json";
import pdvHistorico from "@/assets/lp-pdv-historico.webp.asset.json";
import produtos from "@/assets/lp-produtos.webp.asset.json";
import produtoEditor from "@/assets/lp-produto-editor-2.webp.asset.json";
import estoque from "@/assets/lp-estoque.webp.asset.json";
import estoqueMov from "@/assets/lp-estoque-mov.webp.asset.json";
import autorizacoes from "@/assets/lp-autorizacoes.webp.asset.json";
import financeiro from "@/assets/lp-financeiro.webp.asset.json";
import fiado from "@/assets/lp-fiado.webp.asset.json";
import fornecedores from "@/assets/lp-fornecedores.webp.asset.json";
import mPainel from "@/assets/lp-m-painel.webp.asset.json";
import mAutorizacoes from "@/assets/lp-m-autorizacoes.webp.asset.json";

export const shots = {
  painel: painel.url, pdv: pdv.url, pdvPagamento: pdvPagamento.url, pdvMonitor: pdvMonitor.url,
  pdvHistorico: pdvHistorico.url, produtos: produtos.url, produtoEditor: produtoEditor.url, estoque: estoque.url,
  estoqueMov: estoqueMov.url, autorizacoes: autorizacoes.url, financeiro: financeiro.url, fiado: fiado.url,
  fornecedores: fornecedores.url, mPainel: mPainel.url, mAutorizacoes: mAutorizacoes.url,
};

export const NAV = [
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#funcionalidades", label: "Funcionalidades" },
  { href: "#por-dentro", label: "Por dentro" },
  { href: "#para-quem", label: "Para quem" },
  { href: "#duvidas", label: "Dúvidas" },
];

export const PROBLEMS = [
  {
    pain: "O dinheiro do caixa não bate no fim do dia",
    fix: "Cada caixa é aberto por um funcionário, com valor inicial, sangrias e suprimentos registrados. No fechamento, o sistema compara o valor contado com o valor esperado e mostra a diferença.",
  },
  {
    pain: "Desconto e cancelamento acontecem sem você saber",
    fix: "Desconto fora da regra, cancelamento de venda e ajuste de estoque viram um pedido. Você aprova ou recusa pelo celular, e cada aprovação vale para uma única operação.",
  },
  {
    pain: "O produto acaba e ninguém avisa",
    fix: "Cada produto tem um estoque mínimo. Quando o saldo chega nesse ponto, ele aparece em destaque no painel e na tela de estoque.",
  },
  {
    pain: "Você vende bem, mas não sabe quanto sobra",
    fix: "Você informa o custo de compra, as despesas do mês e o imposto. O sistema estima o lucro de cada produto e sugere um preço para a margem que você quer.",
  },
  {
    pain: "O fiado fica no caderno e se perde",
    fix: "A venda a prazo é registrada no caixa com cliente e vencimento. Juros e multa seguem a regra da loja e o saldo de cada cliente fica sempre atualizado.",
  },
];

export const STEPS = [
  {
    title: "Crie a conta e cadastre a empresa",
    text: "Informe o nome da empresa, a primeira loja e o tipo de negócio. Quem cadastra vira o proprietário, com acesso total. Leva poucos minutos.",
  },
  {
    title: "Cadastre produtos, custos e estoque",
    text: "Lance os produtos com código de barras, preço e custo de compra, e registre a entrada no estoque. Se quiser testar antes, carregue os produtos de exemplo.",
  },
  {
    title: "Crie os acessos da equipe e abra o caixa",
    text: "Cada funcionário entra com o próprio telefone e senha, e vê só o que a função dele permite. O operador abre o caixa e começa a vender.",
  },
  {
    title: "Acompanhe e aprove de onde estiver",
    text: "No painel você vê as vendas do dia, os caixas abertos, o estoque baixo e os pedidos esperando a sua aprovação, no computador ou no celular.",
  },
];

export type Feature = {
  id: string; kicker: string; title: string; lead: string;
  practice: string; solves: string; gain: string; img: string; alt: string; caption: string;
};

export const FEATURES: Feature[] = [
  {
    id: "caixa", kicker: "Frente de caixa", title: "Venda rápida no balcão, sem perder nada",
    lead: "A tela de venda foi feita para o operador trabalhar pelo teclado e pelo leitor de código de barras. Ela mostra os itens, o total e as formas de pagamento em um só lugar.",
    practice: "O operador lê o código ou busca o produto pelo nome, ajusta a quantidade e finaliza. A venda aceita dinheiro com troco, PIX, débito, crédito, vale-alimentação, vale-refeição e fiado, inclusive dividindo o valor em mais de uma forma.",
    solves: "Fila parada por causa de sistema lento e venda perdida quando a tela fecha: o atendimento fica salvo e pode ser retomado.",
    gain: "Atendimento mais rápido e um comprovante para cada venda, com sangria, suprimento e fechamento de caixa registrados.",
    img: shots.pdv, alt: "Tela de venda do MutPDV com seis produtos no atendimento e total da compra",
    caption: "Atendimento em andamento no Caixa 01, com itens, quantidades e total.",
  },
  {
    id: "pagamento", kicker: "Pagamento", title: "Várias formas de pagamento na mesma venda",
    lead: "Na hora de fechar a compra, o operador escolhe a forma de pagamento, informa o valor recebido e o sistema calcula o que falta e o troco.",
    practice: "Dá para somar formas diferentes até completar o total: parte em dinheiro e parte no cartão, por exemplo. PIX e cartão são registrados pelo operador depois de conferir o pagamento.",
    solves: "Erro de troco e venda fechada com valor faltando. A venda só é concluída quando o total está coberto.",
    gain: "Você sabe quanto entrou em cada forma de pagamento, o que facilita a conferência do caixa.",
    img: shots.pdvPagamento, alt: "Janela de pagamento da compra com forma de pagamento, valor recebido, valor restante e troco",
    caption: "Janela de pagamento: valor a pagar, valor restante e troco.",
  },
  {
    id: "monitoramento", kicker: "Acompanhamento dos caixas", title: "Veja o que cada caixa está fazendo agora",
    lead: "O dono e o gerente acompanham os caixas abertos em tempo real, sem precisar ficar ao lado do operador.",
    practice: "A tela mostra quem está em cada caixa, se há um atendimento em andamento, quantos itens já foram passados e o valor da compra. Dá para abrir um caixa e ver os itens.",
    solves: "A falta de visão sobre o que acontece na frente de loja quando você não está presente.",
    gain: "Mais segurança na operação e resposta rápida quando o operador pede ajuda.",
    img: shots.pdvMonitor, alt: "Tela de monitoramento com o Caixa 01 em pagamento e o Caixa 02 fechado",
    caption: "Monitoramento: Caixa 01 em atendimento e Caixa 02 fechado.",
  },
  {
    id: "autorizacoes", kicker: "Autorizações", title: "Nada sensível acontece sem a sua aprovação",
    lead: "Operações que mexem com dinheiro ou estoque dependem de um responsável. O funcionário pede, e você decide.",
    practice: "Descontos, cancelamentos de venda, ajustes e baixas de estoque, diferenças de contagem e mudanças de preço chegam como pedidos com valor e motivo. Você aprova ou recusa com um toque e pode deixar uma observação.",
    solves: "Desconto dado por conta própria, venda cancelada sem explicação e estoque alterado sem registro.",
    gain: "Controle de verdade sobre a loja, mesmo à distância. Cada aprovação vale para uma única operação e fica no histórico.",
    img: shots.autorizacoes, alt: "Tela de autorizações com um pedido de desconto e um pedido de ajuste de estoque pendentes",
    caption: "Dois pedidos esperando decisão: um desconto e um ajuste de estoque.",
  },
  {
    id: "produtos", kicker: "Produtos e lucro", title: "Saiba quanto sobra em cada produto",
    lead: "O cadastro de produtos vai além do preço. Ele mostra uma estimativa do lucro por unidade, já contando as despesas da loja e o imposto.",
    practice: "Você informa o custo de compra e a margem desejada. O sistema divide as despesas do mês entre os produtos, aplica o imposto e mostra o lucro estimado, o preço mínimo e um preço sugerido. O cadastro também guarda foto, código de barras e dados fiscais, com sugestão de NCM pela descrição.",
    solves: "Preço definido no olho e produto vendido com prejuízo sem ninguém perceber.",
    gain: "Decisões de preço com base em números. Os valores são estimativas para apoiar a sua decisão.",
    img: shots.produtos, alt: "Lista de produtos com preço, custo, rateio de despesas, lucro por unidade, preço sugerido e margem",
    caption: "Lista de produtos com custo, lucro por unidade, preço sugerido e margem.",
  },
  {
    id: "estoque", kicker: "Estoque", title: "Estoque com histórico que não se apaga",
    lead: "Cada loja tem o seu saldo. Toda entrada, venda, perda ou ajuste fica registrada com data, quantidade, responsável e motivo.",
    practice: "Você registra a entrada da mercadoria, define o estoque mínimo e acompanha os saldos. As vendas do caixa dão baixa sozinhas. Ajustes e perdas passam pela sua autorização.",
    solves: "Diferença de estoque sem explicação e produto em falta descoberto só quando o cliente pede.",
    gain: "Você sabe o que tem, o que está acabando e quem mexeu em cada item.",
    img: shots.estoqueMov, alt: "Tela de movimentações de estoque com entradas e perdas, quantidade, saldo, usuário e motivo",
    caption: "Movimentações de estoque: tipo, quantidade, saldo, responsável e motivo.",
  },
  {
    id: "fiado", kicker: "Fiado e valores a receber", title: "Venda a prazo organizada, com juros calculados",
    lead: "O fiado sai do caderno. Cada compra a prazo fica ligada ao cliente, com vencimento, e o sistema calcula o que ele deve hoje.",
    practice: "No caixa, o operador escolhe o cliente e o vencimento. Cada loja define juros por dia, multa e dias de tolerância. As condições ficam gravadas na dívida e não mudam se a regra da loja mudar depois. O cliente pode ter um acesso próprio para consultar as compras e o saldo.",
    solves: "Conta esquecida, valor discutido no balcão e cobrança feita de cabeça.",
    gain: "Clareza sobre quanto você tem a receber, de quem e desde quando.",
    img: shots.fiado, alt: "Tela de fiado com compras em aberto, saldo original, juros, multa e total a pagar por cliente",
    caption: "Valores a receber por cliente, com saldo, juros, multa e total.",
  },
  {
    id: "financeiro", kicker: "Financeiro", title: "As despesas do mês dentro da conta",
    lead: "Aluguel, folha, energia e outras despesas fixas ficam cadastradas e entram no cálculo do lucro dos produtos.",
    practice: "Você lança cada despesa mensal uma vez e define o imposto padrão sobre a venda. O relatório mostra o total do mês e quanto cada despesa pesa.",
    solves: "A impressão de lucro que desaparece quando as contas fixas chegam.",
    gain: "Uma visão simples do custo de manter a loja aberta e do efeito disso no preço.",
    img: shots.financeiro, alt: "Relatório financeiro com despesas mensais, imposto padrão e participação de cada despesa",
    caption: "Relatório de despesas recorrentes e imposto padrão da empresa.",
  },
];

export const MORE = [
  { title: "Notas fiscais de compra", text: "Importe o XML da nota do fornecedor ou conecte o certificado digital A1 da empresa para o sistema buscar as notas na SEFAZ. Depois, confira a mercadoria recebida e dê entrada no estoque com aprovação." },
  { title: "Conferência de mercadoria", text: "O conferente tem uma tela própria, simples, para contar o que chegou e registrar o que veio errado, faltando ou danificado, sem acesso a preços ou ao cadastro." },
  { title: "Funcionários e funções", text: "Nove funções prontas, como gerente, operador de caixa, estoquista, conferente, comprador e financeiro. Cada pessoa vê só o que precisa. O operador de caixa, por exemplo, entra direto na tela de venda." },
  { title: "Várias lojas", text: "Cadastre mais de uma loja na mesma empresa. Cada loja tem o seu estoque, os seus caixas e as suas regras de fiado." },
  { title: "Fornecedores", text: "Cadastro com CNPJ, contato, telefone, e-mail e prazo de pagamento, ligado aos produtos que cada um fornece." },
  { title: "Clientes, agenda e ordens de serviço", text: "Para quem presta serviço: cadastro de clientes, profissionais, veículos ou animais, agendamentos sem conflito de horário e ordens de serviço, ativados conforme o tipo de negócio." },
  { title: "Central de Pagamentos", text: "Cadastre as instituições com que a empresa trabalha, as taxas de cada uma e quais operadores podem usá-las. A conexão com maquininhas Cielo já pode ser configurada." },
  { title: "Histórico e auditoria", text: "Vendas, comprovantes e ações importantes ficam em um registro permanente, que não pode ser alterado nem apagado." },
];

export const TOUR = [
  { img: shots.pdvHistorico, alt: "Histórico do Frente de Caixa com vendas finalizadas e botão de comprovante", caption: "Histórico de vendas, com filtros e comprovante de cada venda." },
  { img: shots.estoque, alt: "Saldos de estoque por produto com estoque mínimo e aviso de saldo baixo", caption: "Saldos de estoque, com aviso nos produtos abaixo do mínimo." },
  { img: shots.produtoEditor, alt: "Cadastro de produto com custo de compra, preço, margem, lucro estimado e dados fiscais", caption: "Cadastro do produto: custo, margem, lucro estimado e dados fiscais." },
  { img: shots.fornecedores, alt: "Lista de fornecedores com CNPJ, contato e prazo de pagamento", caption: "Fornecedores com contato e prazo de pagamento." },
];

export const BENEFITS = [
  { title: "Tudo em um só lugar", text: "Caixa, estoque, produtos, fiado e despesas usam os mesmos dados. A venda feita no caixa já baixa o estoque e aparece no painel." },
  { title: "Controle mesmo longe da loja", text: "O painel e as autorizações funcionam no celular. Você decide sobre descontos e cancelamentos de onde estiver." },
  { title: "Menos tempo com conferência", text: "O fechamento de caixa mostra a diferença na hora, e o histórico de estoque explica cada mudança de saldo." },
  { title: "Preço com base em números", text: "O lucro estimado por produto considera custo, despesas e imposto, e mostra onde a margem está apertada." },
  { title: "Cada pessoa no seu papel", text: "O funcionário entra com telefone e senha e encontra só as telas da função dele. Menos erro e menos exposição de informação." },
  { title: "Registro que protege você", text: "Vendas, aprovações e movimentos de estoque ficam guardados com data e responsável, sem possibilidade de apagar." },
];

export const AUDIENCE = [
  { title: "Varejo e comércio", text: "Venda com leitor de código de barras, produtos por peso e controle de estoque.", items: ["Mercadinhos e supermercados", "Hortifrutis", "Adegas e distribuidoras de bebidas", "Farmácias e perfumarias", "Lojas de roupas e calçados", "Materiais de construção e ferragens", "Papelarias e pet shops"] },
  { title: "Serviços e manutenção", text: "Venda de serviços sem mexer no estoque, com agenda e ordens de serviço.", items: ["Oficinas mecânicas e funilarias", "Assistências técnicas", "Salões de beleza e barbearias", "Eletricistas, encanadores e pintores", "Prestadores de serviço em geral"] },
  { title: "Saúde e atendimento", text: "Cadastro de clientes e profissionais, com agendamentos por horário.", items: ["Clínicas e consultórios", "Dentistas", "Fisioterapia e psicologia", "Clínicas de estética", "Veterinárias"] },
];

export const COMPARE = [
  { topic: "Vendas do dia", before: "Somadas à mão no fim do expediente.", after: "Visíveis no painel a qualquer momento, com o número de cupons." },
  { topic: "Descontos e cancelamentos", before: "Dependem da confiança e da memória de cada um.", after: "Passam por um pedido com motivo e ficam no histórico." },
  { topic: "Estoque", before: "Contado quando dá tempo, sem saber o que mudou.", after: "Atualizado a cada venda, com registro de cada movimento." },
  { topic: "Fiado", before: "Anotado no caderno, com juros calculados de cabeça.", after: "Ligado ao cliente, com vencimento, juros e multa calculados." },
  { topic: "Lucro", before: "Uma impressão geral no fim do mês.", after: "Estimado por produto, com despesas e imposto na conta." },
  { topic: "Equipe", before: "Todos usam a mesma senha e veem tudo.", after: "Cada pessoa com o seu acesso e as telas da sua função." },
];

export const FAQ = [
  { q: "Como funciona o MutPDV?", a: "É um sistema que você acessa pelo navegador. Você cadastra a empresa, os produtos e a equipe. O operador vende pela Frente de Caixa, e o dono acompanha vendas, estoque, fiado e pedidos de autorização pelo painel." },
  { q: "Para quem ele é indicado?", a: "Para comércios e prestadores de serviço que vendem no balcão: mercados, hortifrutis, adegas, farmácias, lojas, oficinas, salões, clínicas e outros. No cadastro você escolhe o tipo de negócio e o sistema ativa os recursos que fazem sentido para ele." },
  { q: "Como começo a usar?", a: "Clique em Criar minha conta, informe e-mail e senha ou entre com o Google, e cadastre a empresa e a primeira loja. Depois é só lançar os produtos, criar os acessos da equipe e abrir o caixa. Há produtos de exemplo para quem quer testar antes." },
  { q: "Preciso entender de informática?", a: "Não. As telas estão em português, com textos curtos explicando o que cada uma faz. O funcionário entra com o telefone e uma senha simples, e o operador de caixa cai direto na tela de venda." },
  { q: "Quais funcionalidades estão disponíveis?", a: "Frente de caixa com várias formas de pagamento, acompanhamento dos caixas, autorizações, cadastro de produtos com cálculo de lucro, estoque com histórico, fiado com juros, despesas mensais, notas fiscais de compra, conferência de mercadoria, fornecedores, funcionários por função, várias lojas e auditoria." },
  { q: "Como funciona o acesso?", a: "O proprietário cria a conta com e-mail ou Google. Os funcionários recebem um acesso próprio e entram com telefone e senha. Se alguém perder o acesso, o proprietário gera uma nova senha na hora. O sistema funciona no computador, no tablet e no celular, e precisa de internet." },
  { q: "O PIX e o cartão são confirmados sozinhos?", a: "Hoje o operador registra o PIX e o cartão depois de conferir o pagamento. A conexão com maquininhas Cielo pode ser configurada na Central de Pagamentos. Outras instituições estão em preparação e só aparecem como conectadas quando a ligação com o provedor for real." },
  { q: "O sistema emite nota fiscal?", a: "O sistema recebe e organiza as notas fiscais de compra, por arquivo XML ou buscando na SEFAZ com o certificado digital A1 da empresa. A emissão da nota ao consumidor no caixa está em desenvolvimento e ainda não está liberada." },
  { q: "Existe suporte?", a: "O sistema traz explicações nas próprias telas e mensagens de erro em português. Esta página ainda não traz um canal de atendimento publicado." },
  { q: "Quais são os planos e as condições?", a: "Esta página ainda não traz uma tabela de planos. Criar a conta e cadastrar a empresa não pede cartão nem pagamento." },
];
