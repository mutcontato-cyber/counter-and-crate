import { useEffect, useRef, useState } from "react";
import { acquirePdvChannel } from "@/lib/pdv-channel";

/**
 * Tela do caixa ao vivo para o administrador (estilo AnyDesk, só visualização).
 *
 * O aplicativo Windows do operador captura a tela inteira do computador e
 * transmite por WebRTC direto para o navegador do admin; a sinalização
 * (pedido, oferta, resposta, ICE) vai pelo canal realtime privado do PDV
 * (pdv:<company>, único tópico autorizado pelas políticas do banco).
 * Só funciona dentro do aplicativo (window.mutpdvDesktop); os
 * funcionários são cientes do monitoramento em contrato.
 */
const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  // Retransmissão para redes que bloqueiam a conexão direta (CGNAT etc.).
  // O vídeo continua criptografado de ponta a ponta (DTLS do WebRTC).
  {
    urls: [
      "turn:openrelay.metered.ca:80",
      "turn:openrelay.metered.ca:443",
      "turns:openrelay.metered.ca:443",
    ],
    username: "openrelayproject",
    credential: "openrelayproject",
  },
];

type Signal = {
  sessionId?: string;
  viewerId?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  reason?: string;
};

export function isDesktopApp() {
  return typeof window !== "undefined" && "mutpdvDesktop" in window;
}

/** Lado do operador: fica de prontidão no aplicativo e responde pedidos de visualização dirigidos ao próprio usuário, sem aceite e sem depender de caixa aberto. */
export function useOperatorScreenShare(company: string, sessionId: string | null) {
  const [sharing, setSharing] = useState(false);
  const peers = useRef(new Map<string, RTCPeerConnection>());
  const pendingIce = useRef(new Map<string, RTCIceCandidateInit[]>());
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!company || !sessionId || !isDesktopApp()) return;
    let cancelled = false;

    const stopPeer = (viewerId: string) => {
      peers.current.get(viewerId)?.close();
      peers.current.delete(viewerId);
      if (!peers.current.size) {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setSharing(false);
      }
    };

    const pdv = acquirePdvChannel(company);
    const channel = pdv.channel;
    const send = (event: string, payload: Signal) =>
      channel.send({ type: "broadcast", event, payload });

    channel
      .on("broadcast", { event: "screen-request" }, async ({ payload }) => {
        const { sessionId: target, viewerId } = payload as Signal;
        if (cancelled || target !== sessionId || !viewerId) return;
        void send("screen-ack", { sessionId, viewerId });
        if (peers.current.has(viewerId)) return;
        try {
          if (!streamRef.current) {
            streamRef.current = await navigator.mediaDevices.getDisplayMedia({
              video: { frameRate: { ideal: 12, max: 20 } },
              audio: false,
            });
            streamRef.current.getVideoTracks()[0]?.addEventListener("ended", () => {
              [...peers.current.keys()].forEach(stopPeer);
            });
          }
          const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS });
          peers.current.set(viewerId, peer);
          streamRef.current.getTracks().forEach((track) => peer.addTrack(track, streamRef.current!));
          peer.onicecandidate = (event) => {
            if (event.candidate)
              void send("screen-ice", { sessionId, viewerId, candidate: event.candidate.toJSON() });
          };
          peer.onconnectionstatechange = () => {
            if (["failed", "closed", "disconnected"].includes(peer.connectionState))
              stopPeer(viewerId);
          };
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          setSharing(true);
          await send("screen-offer", { sessionId, viewerId, sdp: offer });
        } catch (error) {
          void send("screen-error", {
            sessionId,
            viewerId,
            reason: error instanceof Error ? error.name : "erro",
          });
          stopPeer(viewerId);
        }
      })
      .on("broadcast", { event: "screen-answer" }, async ({ payload }) => {
        const { sessionId: target, viewerId, sdp } = payload as Signal;
        if (target !== sessionId || !viewerId || !sdp) return;
        const peer = peers.current.get(viewerId);
        if (peer && !peer.currentRemoteDescription) {
          await peer.setRemoteDescription(sdp).catch(() => stopPeer(viewerId));
          for (const candidate of pendingIce.current.get(viewerId) ?? [])
            await peer.addIceCandidate(candidate).catch(() => {});
          pendingIce.current.delete(viewerId);
        }
      })
      .on("broadcast", { event: "screen-ice-viewer" }, async ({ payload }) => {
        const { sessionId: target, viewerId, candidate } = payload as Signal;
        if (target !== sessionId || !viewerId || !candidate) return;
        const peer = peers.current.get(viewerId);
        if (peer?.currentRemoteDescription)
          await peer.addIceCandidate(candidate).catch(() => {});
        else
          pendingIce.current.set(viewerId, [
            ...(pendingIce.current.get(viewerId) ?? []),
            candidate,
          ]);
      })
      .on("broadcast", { event: "screen-stop" }, ({ payload }) => {
        const { sessionId: target, viewerId } = payload as Signal;
        if (target === sessionId && viewerId) stopPeer(viewerId);
      });
    const announce = () => void send("screen-presence", { sessionId });
    pdv.subscribe((state) => {
      if (state === "SUBSCRIBED") announce();
    });
    const heartbeat = setInterval(announce, 15000);

    return () => {
      cancelled = true;
      clearInterval(heartbeat);
      [...peers.current.keys()].forEach(stopPeer);
      pdv.release();
    };
  }, [company, sessionId]);

  return sharing;
}

/** Lado do administrador: pede e recebe a tela de uma sessão de caixa. */
export function useScreenViewer(company: string, sessionId: string | null) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<"idle" | "connecting" | "live" | "failed">("idle");
  const [detail, setDetail] = useState("");

  useEffect(() => {
    if (!company || !sessionId) {
      setStream(null);
      setStatus("idle");
      setDetail("");
      return;
    }
    const viewerId = crypto.randomUUID();
    const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    let cancelled = false;
    let retries = 0;
    let stage = "pedindo a tela ao aplicativo do operador";
    setStatus("connecting");
    setDetail(stage);

    const pdv = acquirePdvChannel(company);
    const channel = pdv.channel;
    const send = (event: string, payload: Signal) =>
      channel.send({ type: "broadcast", event, payload });
    const request = () => {
      void send("screen-request", { sessionId, viewerId }).then((result) => {
        if (!cancelled && result !== "ok") {
          stage = `o servidor recusou o pedido (${result})`;
          setDetail(stage);
        }
      });
    };

    peer.ontrack = (event) => {
      if (!cancelled && event.streams[0]) {
        setStream(event.streams[0]);
        setStatus("live");
      }
    };
    peer.onicecandidate = (event) => {
      if (event.candidate)
        void send("screen-ice-viewer", { sessionId, viewerId, candidate: event.candidate.toJSON() });
    };
    peer.onconnectionstatechange = () => {
      if (cancelled) return;
      if (peer.connectionState === "failed" || peer.connectionState === "closed") {
        setDetail(`a conexão de vídeo falhou depois de ${stage}`);
        setStatus("failed");
      }
    };

    const queuedIce: RTCIceCandidateInit[] = [];
    channel
      .on("broadcast", { event: "screen-ack" }, ({ payload }) => {
        const signal = payload as Signal;
        if (signal.sessionId === sessionId && signal.viewerId === viewerId && !cancelled) {
          stage = "o aplicativo recebeu o pedido e está capturando a tela";
          setDetail(stage);
        }
      })
      .on("broadcast", { event: "screen-offer" }, async ({ payload }) => {
        const signal = payload as Signal;
        if (cancelled || signal.sessionId !== sessionId || signal.viewerId !== viewerId || !signal.sdp)
          return;
        try {
          stage = "recebeu a tela, negociando a conexão de vídeo";
          setDetail(stage);
          await peer.setRemoteDescription(signal.sdp);
          for (const candidate of queuedIce.splice(0))
            await peer.addIceCandidate(candidate).catch(() => {});
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          await send("screen-answer", { sessionId, viewerId, sdp: answer });
        } catch {
          setDetail("falha ao negociar a conexão de vídeo");
          setStatus("failed");
        }
      })
      .on("broadcast", { event: "screen-ice" }, async ({ payload }) => {
        const signal = payload as Signal;
        if (signal.sessionId !== sessionId || signal.viewerId !== viewerId || !signal.candidate)
          return;
        if (peer.currentRemoteDescription)
          await peer.addIceCandidate(signal.candidate).catch(() => {});
        else queuedIce.push(signal.candidate);
      })
      .on("broadcast", { event: "screen-error" }, ({ payload }) => {
        const signal = payload as Signal;
        if (signal.sessionId === sessionId && signal.viewerId === viewerId && !cancelled) {
          setDetail(`o aplicativo não conseguiu capturar a tela (${signal.reason ?? "erro"})`);
          setStatus("failed");
        }
      });
    const onStatus = (state: string) => {
      if (cancelled) return;
      if (state === "SUBSCRIBED") request();
      if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
        setDetail("o canal de comunicação com a loja foi recusado");
        setStatus("failed");
      }
    };
    pdv.subscribe(onStatus);

    const retry = setInterval(() => {
      retries += 1;
      if (retries > 6) {
        clearInterval(retry);
        if (!cancelled)
          setStatus((current) => {
            if (current !== "live") setDetail(`sem resposta: parou em “${stage}”`);
            return current === "live" ? current : "failed";
          });
        return;
      }
      request();
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(retry);
      void send("screen-stop", { sessionId, viewerId });
      peer.close();
      pdv.release(onStatus);
      setStream(null);
      setStatus("idle");
    };
  }, [company, sessionId]);

  return { stream, status, detail };
}
