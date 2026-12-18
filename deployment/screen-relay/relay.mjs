// Túnel de tela do MutPDV: o aplicativo Windows do operador mantém uma
// conexão WebSocket de saída para cá assim que abre; o administrador, no
// navegador, conecta como espectador e recebe os quadros da tela.
//
// Gravação: o administrador pode mandar gravar a tela de um operador por
// tempo indeterminado (até ele parar ou o aplicativo fechar). Os quadros
// viram um MP4 no servidor, visível só para proprietário/gerente/fiscal
// da mesma empresa, e são apagados automaticamente após 5 dias.
//
// Autenticação: primeira mensagem {type:"auth", token} com o token da
// sessão do usuário. O relay confirma o usuário e a empresa no serviço de
// contas (auth/v1/user + rpc my_context) antes de aceitar qualquer papel.
import { WebSocketServer, WebSocket } from "ws";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const PORT = Number(process.env.SCREEN_RELAY_PORT || 3300);
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "";
const RECORDINGS_DIR = process.env.SCREEN_RECORDINGS_DIR || "/var/lib/mutpdv/recordings";
const RETENTION_MS = 5 * 24 * 60 * 60 * 1000;
const MAX_RECORDING_BYTES = 3 * 1024 * 1024 * 1024;
const SUPERVISOR_ROLES = ["proprietario", "gerente_geral", "fiscal"];

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY ausentes");
  process.exit(1);
}
fs.mkdirSync(RECORDINGS_DIR, { recursive: true });

async function verify(token) {
  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` };
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers });
  if (!userRes.ok) return null;
  const user = await userRes.json();
  const ctxRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/my_context`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!ctxRes.ok) return null;
  const ctx = await ctxRes.json();
  if (!user?.id || !ctx?.company_id) return null;
  return { userId: user.id, companyId: ctx.company_id, roles: ctx.roles ?? [] };
}
const isSupervisor = (identity) => SUPERVISOR_ROLES.some((r) => identity.roles.includes(r));

// operatorId -> { ws, companyId, viewers:Set<ws>, recording:null|{...} }
const operators = new Map();
const presenceSockets = new Set();

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(data);
}
function sendJson(ws, obj) {
  send(ws, JSON.stringify(obj));
}
function broadcastPresence(companyId) {
  const entries = [...operators.entries()].filter(([, op]) => op.companyId === companyId);
  const online = entries.map(([id]) => id);
  const recording = entries.filter(([, op]) => op.recording).map(([id]) => id);
  for (const entry of presenceSockets)
    if (entry.companyId === companyId) sendJson(entry.ws, { type: "presence", online, recording });
}
function updateCapture(operatorId) {
  const op = operators.get(operatorId);
  if (!op) return;
  sendJson(op.ws, { type: op.viewers.size || op.recording ? "start" : "stop" });
}

// --- Gravações -----------------------------------------------------------
function companyDir(companyId) {
  const dir = path.join(RECORDINGS_DIR, companyId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function listRecordings(companyId) {
  const dir = path.join(RECORDINGS_DIR, companyId);
  if (!fs.existsSync(dir)) return [];
  const items = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
      if (meta.status === "finished") items.push(meta);
    } catch {
      // Metadado ilegível: ignora.
    }
  }
  return items.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}
function cleanupExpired() {
  if (!fs.existsSync(RECORDINGS_DIR)) return;
  const cutoff = Date.now() - RETENTION_MS;
  for (const company of fs.readdirSync(RECORDINGS_DIR)) {
    const dir = path.join(RECORDINGS_DIR, company);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith(".json")) continue;
      try {
        const meta = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
        const when = Date.parse(meta.endedAt || meta.startedAt);
        if (when < cutoff) {
          fs.rmSync(path.join(dir, `${meta.id}.mp4`), { force: true });
          fs.rmSync(path.join(dir, name), { force: true });
          console.log(`gravação expirada apagada: ${meta.id}`);
        }
      } catch {
        // Ignora arquivos inválidos.
      }
    }
  }
}
cleanupExpired();
setInterval(cleanupExpired, 60 * 60 * 1000);

function startRecording(operatorId, startedBy) {
  const op = operators.get(operatorId);
  if (!op || op.recording) return false;
  const id = randomUUID();
  const dir = companyDir(op.companyId);
  const file = path.join(dir, `${id}.mp4`);
  const meta = {
    id,
    companyId: op.companyId,
    operatorId,
    startedBy,
    startedAt: new Date().toISOString(),
    endedAt: null,
    status: "recording",
    sizeBytes: 0,
  };
  const ffmpeg = spawn("ffmpeg", [
    "-y",
    "-f", "image2pipe",
    "-framerate", "5/2",
    "-i", "-",
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "28",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    file,
  ], { stdio: ["pipe", "ignore", "ignore"] });
  ffmpeg.stdin.on("error", () => {});
  op.recording = { meta, ffmpeg, file, frames: 0 };
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(meta));
  updateCapture(operatorId);
  broadcastPresence(op.companyId);
  console.log(`gravação iniciada: ${id} operador ${operatorId}`);
  return true;
}

function stopRecording(operatorId) {
  const op = operators.get(operatorId);
  const recording = op?.recording;
  if (!recording) return;
  op.recording = null;
  const { meta, ffmpeg, file } = recording;
  ffmpeg.on("close", () => {
    meta.endedAt = new Date().toISOString();
    meta.status = "finished";
    try {
      meta.sizeBytes = fs.statSync(file).size;
    } catch {
      meta.sizeBytes = 0;
    }
    if (!meta.sizeBytes) {
      fs.rmSync(file, { force: true });
      fs.rmSync(path.join(path.dirname(file), `${meta.id}.json`), { force: true });
    } else {
      fs.writeFileSync(path.join(path.dirname(file), `${meta.id}.json`), JSON.stringify(meta));
    }
    console.log(`gravação finalizada: ${meta.id} (${meta.sizeBytes} bytes)`);
    if (op) broadcastPresence(op.companyId);
  });
  try {
    ffmpeg.stdin.end();
  } catch {
    ffmpeg.kill();
  }
  updateCapture(operatorId);
  broadcastPresence(op.companyId);
}

// --- HTTP: lista/download/exclusão das gravações (só admin) --------------
const httpServer = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const json = (status, obj) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(obj));
  };
  if (!url.pathname.startsWith("/recordings")) return json(404, { error: "not found" });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const identity = token ? await verify(token).catch(() => null) : null;
  if (!identity || !isSupervisor(identity)) return json(403, { error: "forbidden" });

  const id = url.pathname.split("/")[2];
  if (!id && req.method === "GET") return json(200, { recordings: listRecordings(identity.companyId) });
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return json(404, { error: "not found" });
  const dir = path.join(RECORDINGS_DIR, identity.companyId);
  const file = path.join(dir, `${id}.mp4`);
  if (req.method === "DELETE") {
    fs.rmSync(file, { force: true });
    fs.rmSync(path.join(dir, `${id}.json`), { force: true });
    return json(200, { ok: true });
  }
  if (req.method === "GET" && fs.existsSync(file)) {
    const size = fs.statSync(file).size;
    res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": size });
    fs.createReadStream(file).pipe(res);
    return;
  }
  return json(404, { error: "not found" });
});

// --- WebSocket: túnel do operador, espectador e presença -----------------
const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });
httpServer.on("upgrade", (req, socket, head) => {
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws, req) => {
  const url = new URL(req.url, "http://localhost");
  const role = url.searchParams.get("role");
  const targetOperator = url.searchParams.get("operator");
  let identity = null;
  let operatorEntry = null;
  let presenceEntry = null;

  const authTimer = setTimeout(() => ws.close(4001, "auth timeout"), 8000);
  ws.isAlive = true;
  ws.on("pong", () => (ws.isAlive = true));

  ws.on("message", async (data, isBinary) => {
    if (!identity) {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type !== "auth" || !msg.token) throw new Error("auth");
        identity = await verify(msg.token);
        if (!identity) throw new Error("invalid");
      } catch {
        clearTimeout(authTimer);
        sendJson(ws, { type: "error", reason: "unauthorized" });
        ws.close(4003, "unauthorized");
        return;
      }
      clearTimeout(authTimer);

      if (role === "operator") {
        const previous = operators.get(identity.userId);
        if (previous && previous.ws !== ws) previous.ws.close(4002, "replaced");
        operatorEntry = {
          ws,
          companyId: identity.companyId,
          viewers: previous?.viewers ?? new Set(),
          recording: previous?.recording ?? null,
        };
        operators.set(identity.userId, operatorEntry);
        sendJson(ws, {
          type: "ready",
          watching: operatorEntry.viewers.size > 0 || Boolean(operatorEntry.recording),
        });
        // Gravação automática: começa assim que o aplicativo conecta e
        // termina quando ele fecha (sem botão para o admin nem operador).
        if (!operatorEntry.recording) startRecording(identity.userId, "automatico");
        broadcastPresence(identity.companyId);
      } else if (role === "viewer") {
        if (!isSupervisor(identity)) {
          sendJson(ws, { type: "error", reason: "forbidden" });
          ws.close(4003, "forbidden");
          return;
        }
        const op = targetOperator ? operators.get(targetOperator) : null;
        if (!op || op.companyId !== identity.companyId) {
          sendJson(ws, { type: "error", reason: "operator-offline" });
          ws.close(4004, "operator offline");
          return;
        }
        operatorEntry = op;
        op.viewers.add(ws);
        sendJson(ws, { type: "ready" });
        updateCapture(targetOperator);
      } else if (role === "presence") {
        if (!isSupervisor(identity)) {
          ws.close(4003, "forbidden");
          return;
        }
        presenceEntry = { ws, companyId: identity.companyId };
        presenceSockets.add(presenceEntry);
        broadcastPresence(identity.companyId);
      } else {
        ws.close(4000, "bad role");
      }
      return;
    }

    // Admin (pelo socket de presença): iniciar/parar gravação.
    if (role === "presence" && !isBinary) {
      try {
        const msg = JSON.parse(data.toString());
        const op = msg.operator ? operators.get(msg.operator) : null;
        if (!op || op.companyId !== identity.companyId) return;
        if (msg.type === "record-start") startRecording(msg.operator, identity.userId);
        if (msg.type === "record-stop") stopRecording(msg.operator);
      } catch {
        // Ignora comandos inválidos.
      }
      return;
    }

    // Operador -> espectadores e gravação: quadros JPEG binários.
    if (role === "operator" && operatorEntry) {
      for (const viewer of operatorEntry.viewers) send(viewer, data);
      const recording = operatorEntry.recording;
      if (recording && isBinary) {
        recording.frames += 1;
        if (recording.ffmpeg.stdin.writable) recording.ffmpeg.stdin.write(data);
        if (recording.frames % 250 === 0) {
          try {
            if (fs.statSync(recording.file).size > MAX_RECORDING_BYTES)
              stopRecording(identity.userId);
          } catch {
            // Arquivo ainda não criado pelo ffmpeg.
          }
        }
      }
    }
  });

  ws.on("close", () => {
    clearTimeout(authTimer);
    if (presenceEntry) presenceSockets.delete(presenceEntry);
    if (role === "operator" && identity && operators.get(identity.userId)?.ws === ws) {
      const op = operators.get(identity.userId);
      // Aplicativo fechou: encerra e salva a gravação, se houver.
      if (op.recording) stopRecording(identity.userId);
      operators.delete(identity.userId);
      for (const viewer of op.viewers) {
        sendJson(viewer, { type: "error", reason: "operator-offline" });
        viewer.close(4004, "operator offline");
      }
      broadcastPresence(identity.companyId);
    }
    if (role === "viewer" && operatorEntry && targetOperator) {
      operatorEntry.viewers.delete(ws);
      updateCapture(targetOperator);
    }
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);

httpServer.listen(PORT, "127.0.0.1", () =>
  console.log(`screen-relay ouvindo em 127.0.0.1:${PORT}`),
);
