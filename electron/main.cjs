const { app, BrowserWindow, dialog, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { appUrl } = JSON.parse(fs.readFileSync(path.join(__dirname, "config.json"), "utf8"));
const target = new URL(appUrl);
if (target.protocol !== "https:") throw new Error("O endereço do MutPDV precisa usar HTTPS.");
function createWindow() {
  const win = new BrowserWindow({
    title: "MutPDV — Frente de Caixa",
    width: 1366,
    height: 768,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#fafaf8",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const allowed = (url) => {
    try {
      return new URL(url).origin === target.origin;
    } catch {
      return false;
    }
  };
  win.webContents.on("will-navigate", (event, url) => {
    if (!allowed(url)) {
      event.preventDefault();
      if (/^https:\/\//.test(url)) shell.openExternal(url);
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("did-fail-load", (_event, code, _description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3)
      dialog
        .showMessageBox(win, {
          type: "warning",
          title: "Não foi possível conectar",
          message: "Confira sua conexão e se o MutPDV está publicado.",
          buttons: ["Tentar novamente", "Fechar"],
        })
        .then(({ response }) => {
          if (response === 0) win.loadURL(target.href);
          else win.close();
        });
  });
  win.loadURL(target.href);
}
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});
app.on("window-all-closed", () => app.quit());
app.whenReady().then(createWindow);
