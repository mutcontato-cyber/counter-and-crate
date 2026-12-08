# Conector fiscal próprio — MutPDV

## O que esta entrega faz

Consulta NF-e de entrada diretamente no Ambiente Nacional, usando o A1 da empresa. Não depende de uma API fiscal comercial. O MutPDV valida o acesso do usuário e assina cada pedido ao conector; certificado, senha e XML ficam criptografados no disco do conector. O conector não recebe a senha de login nem uma chave administrativa do Lovable Cloud.

- Proprietário cadastra, substitui ou remove o A1; proprietário e gerente ativo consultam e recebem notas.
- Empresas têm certificados, documentos e cursor NSU separados. Um CNPJ/ambiente só pode pertencer a uma empresa no conector para evitar duas sequências concorrentes.
- Vários usuários podem usar a mesma empresa. Uma trava persistente impede consultas simultâneas do mesmo CNPJ. Empresas distintas têm travas independentes.
- Produção e homologação são separadas. O CNPJ vem do cadastro da empresa, nunca de um campo livre do usuário.
- A1 RSA, com chave privada, CNPJ no OID ICP-Brasil 2.16.76.1.3.3 e validade vigente. A validação local não substitui a validação de cadeia/revogação feita pela SEFAZ.
- Consulta um lote de até 50 documentos por vez. Salva documentos e cursor juntos; notas completas continuam pendentes até o MutPDV confirmar sua importação. Falhas não descartam XML.
- Busca automática a cada hora enquanto o serviço está ligado (desative com `AUTOMATIC_SYNC=false`). A coleta automática guarda os documentos no conector; a transferência para uma loja do MutPDV ocorre pelo botão Buscar notas/Receber notas pendentes. Não é necessário escolher arquivos XML.
- Ao esgotar documentos, receber 137/656 ou ocorrer erro de comunicação, aguarda pelo menos uma hora. Remover/recolocar A1 preserva o NSU e o intervalo; não reinicia consultas antigas.
- Nenhuma manifestação automática, nenhum lançamento automático no estoque, nenhuma emissão simulada.

## O que NÃO está pronto

Emissão de NF-e/NFC-e, DANFE, assinatura de eventos de manifestação e busca de XML completo a partir de um resumo não estão implementadas. A SEFAZ pode entregar apenas resumos até a manifestação. Esta entrega não resolve esse desbloqueio; não confirme uma operação fiscal apenas para obter um arquivo.

Não houve consulta real à SEFAZ: ainda é preciso instalar o serviço, cadastrar um A1 real, testar os endereços/cadeias de confiança e validar um retorno real. Os testes locais usam documentos sintéticos e não demonstram autorização fiscal.

## Instalação

Use um servidor Linux ou hospedagem de contêineres **sempre ligada**, com Node 24/Docker, HTTPS público e disco persistente. Uma réplica por disco SQLite. Não usar disco temporário, hospedagem que dorme, várias réplicas com discos independentes ou montar SQLite por NFS. Para escalar horizontalmente, migre o armazenamento/travas para PostgreSQL antes de aumentar réplicas.

1. Copie `services/fiscal-connector/` para o servidor (sem node_modules e sem arquivos de certificado).
2. Crie no gerenciador de segredos da hospedagem:
   - `FISCAL_CONNECTOR_SECRET`: segredo aleatório forte, pelo menos 32 caracteres. O mesmo valor será cadastrado no Lovable Cloud por formulário seguro.
   - `FISCAL_ENCRYPTION_KEY`: chave aleatória de 32 bytes, em base64 ou hexadecimal de 64 caracteres. Apenas o conector a utiliza. Gere com o gerenciador de segredos da hospedagem; não envie pelo chat, não coloque no repositório.
3. Construa a imagem com `docker build -t mutpdv-fiscal .`. Configure as variáveis como segredos do contêiner, `DATA_DIR=/data`, `PORT=3000` e um volume persistente gravável pelo usuário `node` (UID 1000) em `/data`.
4. Exponha a porta somente por um proxy HTTPS. Não exponha a porta interna diretamente à internet. Configure limite de corpo de 120 KB, tempo de resposta de pelo menos 60 segundos e remova o registro de corpos/cabeçalhos de requisição nos logs. A imagem roda sem privilégios de root.
5. Permita saída HTTPS na porta 443 aos servidores oficiais da SEFAZ. Mantenha relógio sincronizado, certificados CA e sistema atualizados. Se a cadeia da SEFAZ não estiver no repositório do Node, configure `NODE_EXTRA_CA_CERTS` com um arquivo PEM de autoridades oficiais previamente verificadas. Nunca desative a verificação TLS para contornar falhas.
6. Teste `GET /health`: retorna apenas `{ "ok": true }`, sem dados privados. Não prova conexão com a SEFAZ.
7. No Lovable Cloud, cadastre `FISCAL_CONNECTOR_URL` (endereço HTTPS do conector) e `FISCAL_CONNECTOR_SECRET` (mesmo segredo do servidor). A chave de criptografia não deve ser copiada para o MutPDV. Publique o app para aplicar os segredos no site publicado.
8. Em **Notas fiscais de entrada → Conexão direta com a SEFAZ**, escolha o ambiente, cadastre o A1 e a senha e selecione o estado da empresa. O CNPJ deve estar correto no cadastro da empresa.
9. Escolha a loja e clique em **Buscar notas na SEFAZ**. Verifique as notas recebidas, os resumos e o horário permitido. Conferência e aprovação do estoque permanecem nos fluxos existentes.

Não use ao mesmo tempo outro coletor com um cursor diferente para o mesmo CNPJ/ambiente: a SEFAZ pode bloquear as consultas por sequência divergente. Planeje a migração do coletor existente antes da ativação.

## Operação e backup

- Monitore disponibilidade por `/health`, disco disponível, validade do A1 na tela e resultados reais das consultas. O serviço não imprime certificado, senha, XML ou corpo de requisição.
- Faça backup consistente do SQLite com ferramenta de backup SQLite ou com o serviço parado; não copie só o arquivo principal enquanto WAL está ativo. Guarde o backup criptografado e a chave de criptografia separadamente. Teste a restauração. Perder a chave significa perder acesso aos A1/XML guardados.
- Trocar `FISCAL_CONNECTOR_SECRET` exige atualizar servidor e Lovable Cloud coordenadamente. Trocar `FISCAL_ENCRYPTION_KEY` exige migração/recriptografia; não basta substituir a variável.
- Certificados e documentos ficam guardados até remoção explícita do conector; documentos já importados ficam no MutPDV. Defina política de retenção e acesso aos backups antes do uso comercial.
- Relógio/nonce persistente evitam repetição de chamadas assinadas; a assinatura cobre o corpo inteiro. Somente o servidor MutPDV conhece o segredo compartilhado; nenhuma chamada direta do navegador é permitida.
- Hospedagem e certificado podem ter custo. Não há garantia de um plano gratuito sempre ligado com disco persistente.

## Testes

`npm ci` e `npm test` nesta pasta. Testes de criptografia, isolamento de empresas, assinatura, repetição, concorrência, NSU, limites e XML. `src/lib/fiscal-connector.test.ts` cobre as regras de permissão no MutPDV.

Referências: https://developers.cloudflare.com/workers/runtime-apis/nodejs/https/ e NT 2014.002 v1.40: https://amis.org.br/wp-content/uploads/2026/07/218.-PUBLICADA-NOTA-TECNICA-2014.002-V.1.40-E-RESPECTIVO-SCHEMA.pdf
