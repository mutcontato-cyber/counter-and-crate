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

## Limitação importante: não é uma migração funcional completa

O site abre na VPS, mas as funções que importam o cliente administrativo gerado dependem de uma credencial gerenciada do Lovable Cloud que não pode ser exportada. A instalação **não** colocou a chave pública no lugar dessa credencial nem reduziu permissões.

Afetados: login por telefone, criação/redefinição de funcionários, alteração de telefone e operações Cielo. Não foram declarados funcionando na VPS. Para preservá-los mantendo os dados no Cloud, é necessária uma adaptação que mantenha as operações administrativas em um serviço autorizado no Cloud e as chame da VPS; não há uma chave administrativa disponível para simplesmente copiar ao servidor. Essa adaptação não faz parte da instalação concluída.

Acesso por e-mail, recuperação de senha, login social, redirecionamentos e telas autenticadas na VPS ainda precisam de validação ponta a ponta. A verificação no navegador cobriu a página pública de acesso e a verificação autorizada do conector pelo preview do MutPDV. Não foram usadas senhas de usuários da loja no teste.

Não houve consulta fiscal real. Cadastre um A1 válido de cada empresa e teste a SEFAZ depois de resolver as pendências. Emissão NF-e/NFC-e e manifestação continuam fora do coletor.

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
