const { contextBridge } = require("electron");

// Identifica para a página do PDV que ela está rodando no aplicativo
// Windows do caixa (libera a transmissão de tela para o monitoramento).
contextBridge.exposeInMainWorld("mutpdvDesktop", {
  app: "MutPDV Caixa",
  version: process.env.npm_package_version || "1.1.0",
  platform: process.platform,
});
