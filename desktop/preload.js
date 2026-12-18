const { contextBridge, ipcRenderer } = require("electron");

// Identifica para a página do PDV que ela está rodando no aplicativo
// Windows do caixa (libera a transmissão de tela para o monitoramento).
contextBridge.exposeInMainWorld("mutpdvDesktop", {
  app: "MutPDV Caixa",
  version: "1.2.0",
  platform: process.platform,
  // Entrega o token da sessão logada ao túnel de tela do administrador.
  setScreenToken: (token) => ipcRenderer.invoke("mutpdv:screen-token", token),
});
