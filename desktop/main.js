const { app, BrowserWindow, Menu, shell, dialog, session, desktopCapturer } = require("electron");
const path = require("path");
const { startScreenTunnel } = require("./screen-tunnel");

// O aplicativo é a frente de caixa do MutPDV: abre o PDV do domínio próprio,
// onde o operador faz login, abre e fecha o caixa igual ao site. Como a
// sessão, o carrinho e as solicitações vivem no servidor, o administrador
// monitora os caixas ao vivo pelo navegador e aprova desconto/cancelamento
// sem ir até a máquina do operador.
const PDV_URL = process.env.MUTPDV_PDV_URL || "https://mutpdv.com.br/pdv";
const ALLOWED_HOST = new URL(PDV_URL).host;

let mainWindow = null;
let retryTimer = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: "MutPDV Caixa",
    icon: path.join(__dirname, "build", "icon.png"),
    autoHideMenuBar: true,
    backgroundColor: "#0f172a",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Caixa",
        submenu: [
          {
            label: "Recarregar",
            accelerator: "F5",
            click: () => mainWindow?.webContents.reload(),
          },
          {
            label: "Tela cheia",
            accelerator: "F11",
            click: () => mainWindow?.setFullScreen(!mainWindow.isFullScreen()),
          },
          { type: "separator" },
          { label: "Sair", accelerator: "Alt+F4", role: "quit" },
        ],
      },
      {
        label: "Editar",
        submenu: [
          { label: "Desfazer", role: "undo" },
          { label: "Refazer", role: "redo" },
          { type: "separator" },
          { label: "Recortar", role: "cut" },
          { label: "Copiar", role: "copy" },
          { label: "Colar", role: "paste" },
          { label: "Selecionar tudo", role: "selectAll" },
        ],
      },
    ]),
  );

  const loadPdv = () => {
    if (retryTimer) clearTimeout(retryTimer);
    mainWindow?.loadURL(PDV_URL).catch(() => showOffline());
  };
  const showOffline = () => {
    mainWindow?.loadFile(path.join(__dirname, "offline.html")).catch(() => {});
    retryTimer = setTimeout(loadPdv, 15000);
  };

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, _desc, validatedURL) => {
    // -3 = navegação interrompida (ex.: redirecionamento de login), ignorar.
    if (errorCode === -3) return;
    if (validatedURL && validatedURL.startsWith("file://")) return;
    showOffline();
  });

  // Links externos abrem no navegador padrão; o caixa fica no domínio.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      if (new URL(url).host === ALLOWED_HOST) return { action: "allow" };
    } catch {
      return { action: "deny" };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "file:") return;
      if (parsed.host !== ALLOWED_HOST) {
        event.preventDefault();
        shell.openExternal(url);
      }
    } catch {
      event.preventDefault();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    if (retryTimer) clearTimeout(retryTimer);
  });

  // Monitoramento do administrador: a captura da tela inteira vai pelo
  // túnel nativo (screen-tunnel.js). Este handler fica como reserva para
  // a página pedir a tela sem seletor do sistema.
  session.defaultSession.setDisplayMediaRequestHandler(
    async (_request, callback) => {
      try {
        const sources = await desktopCapturer.getSources({
          types: ["screen"],
          thumbnailSize: { width: 0, height: 0 },
        });
        callback(sources.length ? { video: sources[0] } : {});
      } catch {
        callback({});
      }
    },
    { useSystemPicker: false },
  );

  loadPdv();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(() => {
    startScreenTunnel();
    createWindow();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

process.on("uncaughtException", (error) => {
  dialog.showErrorBox("MutPDV Caixa", `Erro inesperado: ${error.message}`);
});
