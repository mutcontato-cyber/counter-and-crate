import painel from "@/assets/lp-painel.webp.asset.json";
import pdv from "@/assets/lp-pdv.webp.asset.json";
import autorizacoes from "@/assets/lp-autorizacoes.webp.asset.json";

export const shots = { painel: painel.url, pdv: pdv.url, autorizacoes: autorizacoes.url };

export const NAV = [
  { href: "#funcionalidades", label: "Funcionalidades" },
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#para-quem", label: "Para quem" },
  { href: "#duvidas", label: "Dúvidas" },
];

export const PROBLEMS = [
  { pain: "O caixa não bate no fim do dia", fix: "O fechamento compara o valor contado com o esperado e mostra a diferença." },
  { pain: "Desconto e cancelamento sem você saber", fix: "Viram um pedido que você aprova ou recusa pelo celular." },
  { pain: "O produto acaba e ninguém avisa", fix: "O painel destaca tudo o que está abaixo do estoque mínimo." },
  { pain: "Você vende, mas não sabe quanto sobra", fix: "O sistema estima o lucro de cada produto, com despesas e imposto." },
];

export type Feature = { id: string; kicker: string; title: string; lead: string; points: string[]; img: string; alt: string };

export const FEATURES: Feature[] = [
  {
    id: "caixa", kicker: "Frente de caixa", title: "Venda rápida no balcão",
    lead: "O operador lê o código de barras, confere o total e finaliza. O atendimento fica salvo e cada venda gera um comprovante.",
    points: [
      "Dinheiro com troco, PIX, débito, crédito, vales e fiado, inclusive divididos na mesma venda",
      "Produtos por unidade ou por peso",
      "Sangria, suprimento e fechamento de caixa registrados",
      "Dono e gerente acompanham os caixas abertos em tempo real",
    ],
    img: shots.pdv, alt: "Tela de venda do MutPDV com produtos lançados e o total da compra",
  },
  {
    id: "autorizacoes", kicker: "Autorizações", title: "Nada sensível acontece sem a sua aprovação",
    lead: "O funcionário pede, com valor e motivo, e você decide de onde estiver. Cada aprovação vale para uma única operação.",
    points: [
      "Descontos e cancelamentos de venda",
      "Ajustes, perdas e diferenças de estoque",
      "Mudanças de preço",
      "Tudo guardado em um histórico que não pode ser apagado",
    ],
    img: shots.autorizacoes, alt: "Tela de autorizações com um pedido de desconto e um ajuste de estoque aguardando decisão",
  },
];

export const MORE = [
  { title: "Produtos e lucro", text: "Custo, margem desejada, preço sugerido e lucro estimado por unidade." },
  { title: "Estoque", text: "Saldo por loja, estoque mínimo e registro de cada entrada, venda ou perda." },
  { title: "Fiado", text: "Venda a prazo por cliente, com vencimento, juros e multa calculados." },
  { title: "Financeiro", text: "Despesas fixas do mês e imposto padrão dentro da conta do lucro." },
  { title: "Notas fiscais de compra", text: "Importe o XML ou busque na SEFAZ com o certificado A1, confira e dê entrada no estoque." },
  { title: "Equipe por função", text: "Nove funções prontas. Cada pessoa entra com telefone e senha e vê só o que precisa." },
  { title: "Várias lojas", text: "Cada loja com o seu estoque, os seus caixas e as suas regras." },
  { title: "Fornecedores e clientes", text: "Cadastros com contato e prazo; agenda e ordens de serviço para quem presta serviço." },
  { title: "Central de Pagamentos", text: "Instituições, taxas e conexão com maquininhas Cielo." },
];

export const STEPS = [
  { title: "Crie a conta", text: "Cadastre a empresa, a primeira loja e o tipo de negócio." },
  { title: "Lance os produtos", text: "Código de barras, preço, custo e entrada no estoque." },
  { title: "Abra o caixa", text: "Crie os acessos da equipe e comece a vender." },
  { title: "Acompanhe", text: "Vendas, estoque e aprovações no computador ou no celular." },
];

export const AUDIENCE = [
  { title: "Varejo e comércio", text: "Mercados, hortifrutis, adegas, farmácias, lojas de roupas, materiais de construção, papelarias e pet shops." },
  { title: "Serviços e manutenção", text: "Oficinas, assistências técnicas, salões, barbearias e prestadores de serviço em geral." },
  { title: "Saúde e atendimento", text: "Clínicas, consultórios, dentistas, estética e veterinárias, com agenda por horário." },
];

export const FAQ = [
  { q: "Como começo a usar?", a: "Clique em Criar minha conta, informe e-mail e senha ou entre com o Google, e cadastre a empresa. Depois é só lançar os produtos e abrir o caixa. Há produtos de exemplo para quem quer testar antes." },
  { q: "Preciso entender de informática?", a: "Não. As telas estão em português e explicam o que cada uma faz. O operador de caixa entra com telefone e senha e cai direto na tela de venda." },
  { q: "Como funciona o acesso?", a: "O sistema abre no navegador, no computador, no tablet ou no celular, e precisa de internet. O proprietário cria os acessos da equipe e pode gerar uma nova senha quando alguém perde a sua." },
  { q: "O PIX e o cartão são confirmados sozinhos?", a: "Hoje o operador registra o PIX e o cartão depois de conferir o pagamento. A conexão com maquininhas Cielo pode ser configurada na Central de Pagamentos, e outras instituições estão em preparação." },
  { q: "O sistema emite nota fiscal?", a: "Ele recebe e organiza as notas fiscais de compra. A emissão da nota ao consumidor no caixa está em desenvolvimento e ainda não está liberada." },
  { q: "Quais são os planos e o suporte?", a: "Esta página ainda não traz tabela de planos nem canal de atendimento. Criar a conta e cadastrar a empresa não pede cartão nem pagamento." },
];
