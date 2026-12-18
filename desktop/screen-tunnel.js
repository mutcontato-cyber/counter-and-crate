// Túnel de tela do administrador: assim que o operador faz login no
// aplicativo, o processo principal mantém uma conexão de saída com o
// servidor do MutPDV (wss://mutpdv.com.br/screen-relay). Quando o
// administrador abre "Ver tela do computador", o servidor avisa por esse
// túnel e o aplicativo passa a enviar quadros da tela inteira — sem
// depender da página do PDV, sem aceite e sem caixa aberto.
// Funcionários são cientes do monitoramento em contrato.
const { desktopCapturer, ipcMain } = require("electron");
const WebSocket = require("ws");

const RELAY_URL =
  process.env.MUTPDV_SCREEN_RELAY || "wss://mutpdv.com.br/screen-relay?role=operator";
const FRAME_INTERVAL_MS = 400;

let token = null;
let socket = null;
let watching = false;
let captureTimer = null;
let reconnectTimer = null;
let reconnectDelay = 2000;
let capturing = false;

async function captureAndSend() {
  if (!watching || capturing || !socket || socket.readyState !== WebSocket.OPEN) return;
  if (socket.bufferedAmount > 512 * 1024) return; // rede lenta: pula quadro
  capturing = true;
  try {
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: { width: 1600, height: 1600 },
    });
    const thumbnail = sources[0]?.thumbnail;
    if (thumbnail && !thumbnail.isEmpty() && socket.readyState === WebSocket.OPEN) {
      socket.send(thumbnail.toJPEG(60));
    }
  } catch {
    // Captura indisponível neste instante; tenta no próximo quadro.
  } finally {
    capturing = false;
  }
}

function setWatching(value) {
  watching = value;
  if (watching && !captureTimer) {
    void captureAndSend();
    captureTimer = setInterval(captureAndSend, FRAME_INTERVAL_MS);
  }
  if (!watching && captureTimer) {
    clearInterval(captureTimer);
    captureTimer = null;
  }
}

function connect() {
  if (!token || socket) return;
  const ws = new WebSocket(RELAY_URL);
  socket = ws;

  ws.on("open", () => {
    reconnectDelay = 2000;
    ws.send(JSON.stringify({ type: "auth", token }));
  });
  ws.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type === "start") setWatching(true);
      if (msg.type === "stop") setWatching(false);
      if (msg.type === "ready") setWatching(Boolean(msg.watching));
    } catch {
      // Mensagem inesperada: ignora.
    }
  });
  ws.on("close", () => {
    if (socket === ws) socket = null;
    setWatching(false);
    scheduleReconnect();
  });
  ws.on("error", () => {
    try {
      ws.close();
    } catch {
      // Já fechado.
    }
  });
}

function scheduleReconnect() {
  if (!token || reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, reconnectDelay);
  reconnectDelay = Math.min(reconnectDelay * 2, 30000);
}

function setToken(nextToken) {
  const changed = nextToken !== token;
  token = nextToken || null;
  if (!token) {
    setWatching(false);
    socket?.close();
    socket = null;
    return;
  }
  if (changed && socket) {
    // Token novo (login/refresh): reconecta para reautenticar no relay.
    const old = socket;
    socket = null;
    old.close();
  }
  connect();
}

function startScreenTunnel() {
  ipcMain.handle("mutpdv:screen-token", (_event, nextToken) => {
    if (typeof nextToken === "string" && nextToken.length > 20) setToken(nextToken);
    else if (nextToken === null) setToken(null);
  });
}

module.exports = { startScreenTunnel };
