// Túnel de tela do MutPDV: o aplicativo Windows do operador mantém uma
// conexão WebSocket de saída para cá assim que abre; o administrador, no
// navegador, conecta como espectador e recebe os quadros da tela.
// Nada é gravado: os quadros só passam pelo relay em tempo real.
//
// Autenticação: primeira mensagem {type:"auth", token} com o token da
// sessão do usuário. O relay confirma o usuário e a empresa no serviço de
// contas (auth/v1/user + rpc my_context) antes de aceitar qualquer papel.
// Espectador precisa ser proprietário/gerente/fiscal da mesma empresa.
import { WebSocketServer, WebSocket } from "ws";

const PORT = Number(process.env.SCREEN_RELAY_PORT || 3300);
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "";
const SUPERVISOR_ROLES = ["proprietario", "gerente_geral", "fiscal"];

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY ausentes");
  process.exit(1);
}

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

// operatorId -> { ws, companyId, viewers:Set<ws> }
const operators = new Map();
// presence sockets: { ws, companyId }
const presenceSockets = new Set();

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(data);
}
function sendJson(ws, obj) {
  send(ws, JSON.stringify(obj));
}
function broadcastPresence(companyId) {
  const online = [...operators.entries()]
    .filter(([, op]) => op.companyId === companyId)
    .map(([id]) => id);
  for (const entry of presenceSockets)
    if (entry.companyId === companyId) sendJson(entry.ws, { type: "presence", online });
}

const wss = new WebSocketServer({ host: "127.0.0.1", port: PORT, maxPayload: 2 * 1024 * 1024 });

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
        operatorEntry = { ws, companyId: identity.companyId, viewers: previous?.viewers ?? new Set() };
        operators.set(identity.userId, operatorEntry);
        sendJson(ws, { type: "ready", watching: operatorEntry.viewers.size > 0 });
        broadcastPresence(identity.companyId);
      } else if (role === "viewer") {
        if (!SUPERVISOR_ROLES.some((r) => identity.roles.includes(r))) {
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
        sendJson(op.ws, { type: "start" });
      } else if (role === "presence") {
        if (!SUPERVISOR_ROLES.some((r) => identity.roles.includes(r))) {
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

    // Operador -> espectadores: quadros binários (JPEG) e avisos JSON.
    if (role === "operator" && operatorEntry) {
      for (const viewer of operatorEntry.viewers) send(viewer, data);
    }
  });

  ws.on("close", () => {
    clearTimeout(authTimer);
    if (presenceEntry) presenceSockets.delete(presenceEntry);
    if (role === "operator" && identity && operators.get(identity.userId)?.ws === ws) {
      const op = operators.get(identity.userId);
      operators.delete(identity.userId);
      for (const viewer of op.viewers) {
        sendJson(viewer, { type: "error", reason: "operator-offline" });
        viewer.close(4004, "operator offline");
      }
      broadcastPresence(identity.companyId);
    }
    if (role === "viewer" && operatorEntry) {
      operatorEntry.viewers.delete(ws);
      if (!operatorEntry.viewers.size) sendJson(operatorEntry.ws, { type: "stop" });
    }
  });
});

// Mantém conexões vivas e derruba as mortas.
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

console.log(`screen-relay ouvindo em 127.0.0.1:${PORT}`);
