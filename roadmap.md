# Trabalho atual
- [x] Nome fantasia ausente consultado pelo CNPJ público nos resumos e detalhes, com origem identificada e XML preservado; 15 testes passaram e consulta real conferida no preview e na VPS, sem eventos fiscais.
- [x] Razão social e nome fantasia nos detalhes e XML; conferidos no preview e na VPS com notas fictícias, sem inventar nomes ausentes.
- [x] Cinco opções por nota: compra desconhecida, recusa total e ocorrência por produtos errados/faltantes/danificados; revisão individual, histórico criptografado e conector atualizado na VPS. 61 testes locais passaram; telas conferidas nas duas versões e histórico real consultado sem envio fiscal.
- [x] Datas completas, detalhes e leitura do XML com produtos; filtros mensais e histórico sem corte de 500 notas; continuidade sequencial com intervalos preservados.
- [x] Atualizar e conferir essas melhorias no preview e na VPS com 501 notas fictícias; 12 testes passaram, sem importar notas ou enviar eventos reais.
- [x] Resumos por nota, aprovação individual e envio somente de Ciência da Emissão com A1; testes de assinatura/isolamento e cancelamento verificado no preview e na VPS, sem eventos reais.
- [x] A1 com seleção verde e nome do arquivo; histórico por operação protegida, testes de cadastro/remoção e verificação no domínio da VPS sem substituir o certificado real.
- [x] Abertura por funcionário: retomar caixa existente, indicar ocupação e preservar caixas simultâneos.
- [x] Conferir administrador e gerente acompanhando os itens ao vivo.
- [x] Fiado com cliente e vencimento no PDV.
- [x] Painel autenticado do cliente: estabelecimentos, compras, saldo, juros e total.
- [x] Configuração por loja: juros simples diários ou multa mais juros, com tolerância.
- [ ] Pagamento PIX no painel com confirmação segura — aguarda conta de cada comerciante e integração real.
- [x] Central de Pagamentos por empresa: provedores, configuração, taxas, contas, padrões e permissões.
- [x] Estrutura de transações, liquidações e adaptadores, seleção segura no checkout.
- [ ] Integrações reais PIX/TEF/cartões — aguardam credenciais, protocolos oficiais e equipamento local quando necessário.
- [x] Perfis comerciais por empresa, recursos e nomenclaturas configuráveis.
- [x] Produtos e serviços, clientes, profissionais, veículos, animais, agenda e ordens de serviço.
- [x] Fiscal, permissões por operação e ajuste de desconto supervisionado.
- [x] Demonstração de mercadinho, clínica e mecânica; testes integrados e isolamento.
- [x] Frente de Caixa /pdv: abertura, leitura, carrinho persistente, pagamentos, comprovante e fechamento.
- [x] Supervisão ao vivo, autorizações vinculadas à operação, histórico e regras de acesso.
- [x] Arquivos para aplicação Windows, instruções e pacote de preparação; não inclui executável compilado.
- [x] Testes de cálculos, permissões, aprovações simultâneas e operação no navegador com contas isoladas.

## Dependências de distribuição
- [ ] Publicação do site — aguarda o proprietário; a aplicação Windows abre o /pdv publicado e requer internet.
- [ ] Compilação e teste no Windows — arquivos e script prontos, sem ambiente Windows neste sandbox.

## Pendências anteriores fora desta entrega
- [ ] Sugestões de CEST — dependem de fonte oficial acessível.
- [ ] Sugestões oficiais de classificação IS — dependem de fonte específica verificada.

## Notas fiscais (NF-e / NFC-e)
- [x] Importar XML real de NF-e de entrada, conferência, divergências e entrada no estoque
- [x] Conector próprio A1: consulta DF-e, criptografia, NSU persistente e isolamento por empresa
- [x] Área SEFAZ em Notas de entrada: cadastro do A1 e recebimento dos XML completos sem escolher arquivos
- [x] Instalar conector na VPS Ubuntu com HTTPS, disco persistente e segredos protegidos
- [ ] Validar consulta real à SEFAZ — aguarda certificado A1 de cada empresa
- [x] Ciência da Emissão (210210) por aprovação individual do proprietário; assinatura A1, registro da autorização, recibos correlacionados e intervalos preservados.
- [ ] Primeiro envio real de ciência e liberação do XML — aguarda o proprietário aprovar uma nota na tela; nenhum evento foi enviado nos testes.
- [x] Desconhecimento da operação (210220) e operação não realizada (210240), com aprovação individual, justificativa e recibos por nota; sem reenvio automático após resultado incerto.
- [ ] Primeiro envio real de declaração conclusiva — aguarda o proprietário escolher e aprovar uma nota específica; testes não enviaram eventos fiscais.
- [ ] Confirmação da operação, retificação de declaração e cancelamento fiscal pelo emitente — fora desta entrega.
- [ ] Emitir NF-e (DANFE A4) e NFC-e (cupom) a partir das vendas — aguarda integração de emissão, CSC da SEFAZ e dados fiscais

## Instalação Ubuntu VPS
- [x] Inspecionar VPS e instalar Node, Nginx e firewall sem apagar dados
- [x] Instalar site e conector como serviços isolados na VPS, sem migrar dados
- [x] Conferir página HTTPS, assinaturas, bloqueio de repetição e backup consistente
- [x] Ativar HTTPS em mutpdv.com.br e www; conector pelo mesmo domínio
- [x] Disponibilizar imagens da marca no domínio da VPS
- [x] Adaptar telefone, funcionários e Cielo na VPS via conexão autenticada com Lovable Cloud
- [x] Publicar e verificar conexão protegida; VPS autenticada, imagens, funcionários e SEFAZ testados
- [ ] Liberar retornos de mutpdv.com.br e www no Cloud — alteração disponível apenas ao proprietário
- [ ] Verificar login com senha real, criação/redefinição de contas, entrega de recuperação e Google — aguarda liberação e teste real
- [ ] Backup fora da VPS — aguarda destino externo do usuário

## Venda com e sem nota + NFC-e (em andamento)
- [ ] Permissões por função, com ajuste individual por funcionário
- [x] Tela para cadastrar CSC e ID do CSC (guardados no conector, por empresa)
- [ ] Aguardando: usuário cadastrar A1 + CSC em Homologação e clicar em Emitir NFC-e de teste
- [x] Emissão NFC-e no conector (XML, assinatura A1, QR Code v2, envio SEFAZ-GO) — falta validar com a SEFAZ
- [ ] Cupom impresso (DANFE NFC-e)
- [ ] Modalidades no caixa, estoque único, histórico e relatórios separados
