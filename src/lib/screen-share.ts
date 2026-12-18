import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Tela do computador do operador ao vivo para o administrador.
 *
 * O aplicativo Windows mantém um túnel WebSocket de saída para
 * wss://mutpdv.com.br/screen-relay assim que o operador faz login
 * (desktop/screen-tunnel.js). O admin conecta no mesmo relay como
 * espectador e recebe quadros JPEG da tela inteira. O relay autentica
 * os dois lados e só permite espectador proprietário/gerente/fiscal da
 * mesma empresa. Funcionários são cientes do monitoramento em contrato.
 */
const RELAY_URL = "wss://mutpdv.com.br/screen-relay";

type DesktopBridge = {
  setScreenToken?: (token: string | null) => Promise<void>;
};

export function isDesktopApp() {
  return typeof window !== "undefined" && "mutpdvDesktop" in window;
}

/** No aplicativo: entrega o token da sessão ao túnel nativo e mantém atualizado. */
export function useDesktopScreenTunnel() {
  useEffect(() => {
    if (!isDesktopApp()) return;
    const bridge = (window as unknown as { mutpdvDesktop?: DesktopBridge }).mutpdvDesktop;
    if (!bridge?.setScreenToken) return;
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) void bridge.setScreenToken?.(data.session?.access_token ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void bridge.setScreenToken?.(session?.access_token ?? null);
    });
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);
}

async function relaySocket(query: string): Promise<WebSocket | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  const ws = new WebSocket(`${RELAY_URL}?${query}`);
  ws.binaryType = "blob";
  ws.addEventListener("open", () => ws.send(JSON.stringify({ type: "auth", token })));
  return ws;
}

export type ScreenRecording = {
  id: string;
  operatorId: string;
  startedAt: string;
  endedAt: string | null;
  sizeBytes: number;
};

/** Aplicativos conectados e gravações em andamento; controla gravar/parar. */
export function useAppPresence() {
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [recording, setRecording] = useState<Set<string>>(new Set());
  const socketRef = useRef<WebSocket | null>(null);
  useEffect(() => {
    let ws: WebSocket | null = null;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const connect = async () => {
      ws = await relaySocket("role=presence");
      if (!ws || cancelled) return;
      socketRef.current = ws;
      ws.addEventListener("message", (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            online?: string[];
            recording?: string[];
          };
          if (msg.type === "presence") {
            if (Array.isArray(msg.online)) setOnline(new Set(msg.online));
            if (Array.isArray(msg.recording)) setRecording(new Set(msg.recording));
          }
        } catch {
          // Ignora mensagens inesperadas.
        }
      });
      ws.addEventListener("close", () => {
        if (!cancelled) retry = setTimeout(connect, 10000);
      });
    };
    void connect();
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      ws?.close();
    };
  }, []);
  const controlRecording = (operatorId: string, start: boolean) => {
    socketRef.current?.send(
      JSON.stringify({ type: start ? "record-start" : "record-stop", operator: operatorId }),
    );
  };
  return { online, recording, controlRecording };
}

async function recordingsFetch(path: string, init?: RequestInit) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("sessão não encontrada");
  const response = await fetch(`/screen-recordings${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("não foi possível acessar as gravações");
  return response;
}

export async function listRecordings(): Promise<ScreenRecording[]> {
  const response = await recordingsFetch("");
  const body = (await response.json()) as { recordings: ScreenRecording[] };
  return body.recordings;
}

export async function recordingVideoUrl(id: string): Promise<string> {
  const response = await recordingsFetch(`/${id}`);
  return URL.createObjectURL(await response.blob());
}

export async function deleteRecording(id: string): Promise<void> {
  await recordingsFetch(`/${id}`, { method: "DELETE" });
}

/** Admin: recebe os quadros da tela de um operador pelo túnel. */
export function useScreenViewer(operatorId: string | null) {
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "connecting" | "live" | "failed">("idle");
  const [detail, setDetail] = useState("");
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!operatorId) {
      setStatus("idle");
      setDetail("");
      setFrameUrl(null);
      return;
    }
    let ws: WebSocket | null = null;
    let cancelled = false;
    setStatus("connecting");
    setDetail("conectando ao túnel do aplicativo");
    setFrameUrl(null);

    void relaySocket(`role=viewer&operator=${encodeURIComponent(operatorId)}`).then((socket) => {
      if (!socket) {
        if (!cancelled) {
          setDetail("sessão do administrador não encontrada");
          setStatus("failed");
        }
        return;
      }
      if (cancelled) {
        socket.close();
        return;
      }
      ws = socket;
      socket.addEventListener("message", (event) => {
        if (cancelled) return;
        if (event.data instanceof Blob) {
          const url = URL.createObjectURL(event.data);
          if (urlRef.current) URL.revokeObjectURL(urlRef.current);
          urlRef.current = url;
          setFrameUrl(url);
          setStatus("live");
          setDetail("");
          return;
        }
        try {
          const msg = JSON.parse(String(event.data)) as { type?: string; reason?: string };
          if (msg.type === "ready") setDetail("aplicativo conectado, aguardando a tela");
          if (msg.type === "error") {
            setDetail(
              msg.reason === "operator-offline"
                ? "o aplicativo do operador não está conectado (fechado ou versão antiga)"
                : msg.reason === "forbidden"
                  ? "seu usuário não tem permissão para ver a tela"
                  : "o servidor recusou a conexão",
            );
            setStatus("failed");
          }
        } catch {
          // Ignora mensagens inesperadas.
        }
      });
      socket.addEventListener("close", () => {
        if (!cancelled)
          setStatus((current) => {
            if (current !== "failed") setDetail("a conexão com o túnel foi encerrada");
            return current === "live" || current === "connecting" ? "failed" : current;
          });
      });
    });

    return () => {
      cancelled = true;
      ws?.close();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    };
  }, [operatorId]);

  return { frameUrl, status, detail };
}
