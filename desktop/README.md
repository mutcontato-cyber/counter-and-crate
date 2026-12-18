# MutPDV Caixa (Windows)

Aplicativo Windows da frente de caixa. Ele abre o PDV de
https://mutpdv.com.br/pdv em janela própria: o operador instala, faz login,
abre e fecha o caixa igual ao site.

Como sessão, carrinho e solicitações vivem no servidor, o administrador
monitora os caixas ao vivo pelo navegador (menu **Monitorar caixas** /
**Autorizações**) e aprova desconto ou cancelamento sem ir até a máquina do
operador — a decisão sincroniza com o caixa na hora.

No **Monitorar caixas**, o botão **Ver tela do computador** transmite a tela
inteira do computador do operador ao vivo (só visualização), para conferir
se ele está no caixa ou em outra coisa. Assim que o operador faz login, o
aplicativo abre um túnel de saída para o servidor do MutPDV
(`wss://mutpdv.com.br/screen-relay`, ver `screen-tunnel.js` e
`deployment/screen-relay/`); o painel mostra “aplicativo conectado” quando
o túnel está de pé. Os funcionários são cientes do monitoramento em
contrato.

## Gerar o instalador

O build roda no GitHub Actions em máquina Windows
(`.github/workflows/desktop-windows.yml`):

- push em `desktop/**` gera os artefatos do build;
- tag `caixa-vX.Y.Z` publica uma release com o instalador
  (`MutPDV-Caixa-X.Y.Z-x64.exe`, NSIS, atalho na área de trabalho) e a
  versão portátil (roda sem instalar).

Local (Windows): `npm install && npm run dist`.

## Atalhos

- `F5` recarregar, `F11` tela cheia, `Alt+F4` sair.
- Sem internet, mostra tela de reconexão e tenta de novo a cada 15s; o caixa
  aberto continua registrado no servidor.

Variável `MUTPDV_PDV_URL` troca o endereço aberto (testes).
