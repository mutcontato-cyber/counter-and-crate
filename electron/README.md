# MutPDV — preparação para Windows

Esta pasta contém os arquivos da aplicação de computador, não um executável já compilado.

## Como funciona

A janela abre o Frente de Caixa `/pdv` do MutPDV publicado. Usa a mesma conta, permissões e dados da versão web. Precisa de internet; não há vendas offline nem fila de sincronização. Mudanças publicadas no site chegam à aplicação Windows sem redistribuir o programa.

## Antes de gerar

1. Publique o MutPDV no Lovable, incluindo as mudanças do Frente de Caixa.
2. Confira `config.json`: `appUrl` deve ser o endereço publicado completo, terminando em `/pdv`. O endereço atual é o endereço principal disponível do projeto; se renomear o endereço, atualize-o aqui.
3. Instale o Node.js LTS no Windows.
4. Abra o PowerShell nesta pasta e execute `powershell -ExecutionPolicy Bypass -File .\package-windows.ps1`.
5. Abra `release\MutPDV-win32-x64\MutPDV.exe`. Distribua a pasta inteira, não apenas o `.exe`.

Não há senhas, chaves privadas ou dados de clientes nestes arquivos. Cada pessoa entra com seu próprio acesso ao sistema.

## Limites importantes

- A compilação Windows não foi executada nem testada em Windows nesta entrega.
- O pacote gerado é portátil, não é um instalador. A assinatura digital e o instalador ficam para uma distribuição posterior. O Windows pode exibir aviso de editor desconhecido.
- Google bloqueia login dentro de janelas Electron; na aplicação Windows, use o acesso por e-mail e senha do MutPDV.
- O comprovante usa a impressão do Windows. Não há integração direta com balanças, gavetas, TEF ou impressoras fiscais.
- PIX e cartão são registros manuais; confirme o recebimento antes de finalizar. Cancelar uma venda não realiza estorno bancário.
