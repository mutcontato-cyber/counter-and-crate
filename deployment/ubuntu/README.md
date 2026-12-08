# Instalação Ubuntu — MutPDV

## Situação verificada

- VPS Ubuntu 22.04: site e conector como serviços `mutpdv-web` e `mutpdv-fiscal`.
- Domínios HTTPS: `https://mutpdv.com.br` e `https://www.mutpdv.com.br`.
- Conector assinado: `https://mutpdv.com.br/v1/command`; verificação pública sem dados: `/fiscal-health`.
- Portas internas somente em localhost: site 3100 e conector 3200. Nginx recebe HTTPS.
- Dados, contas e arquivos do aplicativo permanecem no Lovable Cloud. Não houve migração ou exclusão de dados.
- Site externo construído com `NITRO_PRESET=node-server npm run build`, sem alterar o destino de publicação do projeto Lovable.
- Arquivos do site em `/opt/mutpdv/web/.output`, fonte de instalação em `/opt/mutpdv/source`, conector em `/opt/mutpdv/fiscal`.
- Configurações sensíveis em `/etc/mutpdv/web.env` e `/etc/mutpdv/fiscal.env`, acesso root somente. Nunca copie esses arquivos para o repositório nem imprima seu conteúdo.
- A chave aleatória protegida `FISCAL_STORAGE_KEY` é convertida com SHA-256 para 32 bytes durante a instalação e salva em base64 como `FISCAL_ENCRYPTION_KEY` apenas na VPS. Não substitua uma chave depois de cadastrar certificados sem recriptografar os registros.
- Firewall permite SSH e Nginx; usuário de serviço sem login, reinício automático, atualizações de segurança e renovação HTTPS agendados.
- Backup SQLite consistente diário às 03:00 UTC em `/var/backups/mutpdv-fiscal`, com dados criptografados e arquivos de acesso root. Integridade do primeiro backup verificada. Ainda não há cópia externa do servidor: planeje armazenamento externo e política de retenção.

## Acesso funcional pela VPS

- A VPS executa o aplicativo Node completo, não apenas páginas estáticas. As contas e os dados continuam no Lovable Cloud.
- Telefone, funcionários e Cielo usam `CLOUD_OPERATIONS_URL=https://counter-and-crate.lovable.app/api/public/cloud-operations`, definido somente em `/etc/mutpdv/web.env`. A conexão publicada verifica a sessão do usuário e as permissões de cada operação; telefone só retorna sessão após senha válida. Nenhuma chave administrativa foi copiada para a VPS.
- Os mesmos validadores e operações protegidas são compartilhados pelo site no Cloud e pela conexão externa. Não chamar funções de servidor dentro de outra função de servidor.
- Imagens públicas da marca estão espelhadas em `/var/www/mutpdv-assets/__l5e/assets-v1/`, preservando os caminhos originais. Para novas imagens públicas, executar `python3 deployment/ubuntu/sync-public-assets.py --origin <origem-que-serve-os-assets> --destination /var/www/mutpdv-assets`; não mover fotos privadas de produtos e notas para essa pasta.
- Verificado no navegador: imagens na página de acesso, abas de entrada/cadastro, página de recuperação, sessão autenticada no domínio, funcionários, comunicação fiscal e formulário A1. Login por telefone com senha inválida alcançou a conexão protegida e foi recusado; regras de cadastro de funcionário e cobrança Cielo foram exercitadas sem alterar dados.
- Ainda não verificado: login com uma senha real, criação de conta real, entrega/uso do e-mail de recuperação, redefinição real de funcionário e cobrança real Cielo.

### Liberação do domínio para recuperação e Google

A lista de retornos permitidos ainda não inclui a VPS. O proprietário precisa abrir **Lovable Cloud → Usuários → Configurações de autenticação → Avançado → URLs de redirecionamento** e adicionar `https://mutpdv.com.br/**` e `https://www.mutpdv.com.br/**`. Só o usuário pode alterar essa lista; nenhum segredo é necessário. Sem isso, recuperação pode voltar ao endereço Lovable e Google pode recusar o retorno. O Nginx encaminha `/~oauth/` para o serviço publicado, mas o fluxo Google ainda precisa de teste após a liberação.

### Situação SEFAZ

Site e conector atualizados com Ciência da Emissão, Desconhecimento da Operação e Operação não Realizada, sempre mediante aprovação individual do proprietário. Histórico real do conector e revisão sem envio foram verificados no preview e no domínio; os testes de assinatura e recibos usam documentos fictícios e não enviam eventos à SEFAZ. Certificados, XML, NSU e intervalos foram preservados na atualização com backup prévio. As cinco opções de problema e a razão social/nome fantasia foram conferidas nas telas. Emissão, confirmação da operação, retificação e cancelamento fiscal pelo emitente permanecem fora desta entrega; o coletor não movimenta estoque automaticamente.

## Manutenção

- Serviços: `systemctl status mutpdv-web mutpdv-fiscal`.
- Reinício: `systemctl restart mutpdv-web mutpdv-fiscal`.
- Nginx: testar com `nginx -t` antes de `systemctl reload nginx`.
- HTTPS: renovação pelo `certbot.timer`; validar periodicamente com `certbot renew --dry-run`.
- Backup manual: `systemctl start mutpdv-fiscal-backup.service`.
- Atualizar o site: gerar uma nova `.output` Node em pasta separada, verificar, substituir a saída mantendo a versão anterior para retorno e reiniciar o serviço. O botão Publicar do Lovable não atualiza a VPS.
- Atualizar conector: copiar somente código/dependências; preservar `/var/lib/mutpdv-fiscal`, os backups e as chaves.
- Não publicar logs que contenham dados pessoais; nunca registrar cabeçalhos assinados ou corpos com A1/senhas.
- Recomenda-se trocar a senha root que foi enviada no chat e posteriormente configurar acesso SSH por chave com um administrador próprio; não desligar acesso existente antes de testar o novo.
