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
const ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

type Signal = {
  sessionId?: string;
  viewerId?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

export function isDesktopApp() {
  return typeof window !== "undefined" && "mutpdvDesktop" in window;
}

/** Lado do operador: responde pedidos de visualização da própria sessão. */
export function useOperatorScreenShare(company: string, sessionId: string | null) {
  const [sharing, setSharing] = useState(false);
  const peers = useRef(new Map<string, RTCPeerConnection>());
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
        if (cancelled || target !== sessionId || !viewerId || peers.current.has(viewerId))
          return;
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
        } catch {
          void send("screen-error", { sessionId, viewerId });
          stopPeer(viewerId);
        }
      })
      .on("broadcast", { event: "screen-answer" }, async ({ payload }) => {
        const { sessionId: target, viewerId, sdp } = payload as Signal;
        if (target !== sessionId || !viewerId || !sdp) return;
        const peer = peers.current.get(viewerId);
        if (peer && !peer.currentRemoteDescription)
          await peer.setRemoteDescription(sdp).catch(() => stopPeer(viewerId));
      })
      .on("broadcast", { event: "screen-ice-viewer" }, async ({ payload }) => {
        const { sessionId: target, viewerId, candidate } = payload as Signal;
        if (target !== sessionId || !viewerId || !candidate) return;
        await peers.current.get(viewerId)?.addIceCandidate(candidate).catch(() => {});
      })
      .on("broadcast", { event: "screen-stop" }, ({ payload }) => {
        const { sessionId: target, viewerId } = payload as Signal;
        if (target === sessionId && viewerId) stopPeer(viewerId);
      });
    pdv.subscribe();

    return () => {
      cancelled = true;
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

  useEffect(() => {
    if (!company || !sessionId) {
      setStream(null);
      setStatus("idle");
      return;
    }
    const viewerId = crypto.randomUUID();
    const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    let cancelled = false;
    let retries = 0;
    setStatus("connecting");

    const pdv = acquirePdvChannel(company);
    const channel = pdv.channel;
    const send = (event: string, payload: Signal) =>
      channel.send({ type: "broadcast", event, payload });
    const request = () => void send("screen-request", { sessionId, viewerId });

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
      if (!cancelled && ["failed", "closed"].includes(peer.connectionState))
        setStatus("failed");
    };

    channel
      .on("broadcast", { event: "screen-offer" }, async ({ payload }) => {
        const signal = payload as Signal;
        if (cancelled || signal.sessionId !== sessionId || signal.viewerId !== viewerId || !signal.sdp)
          return;
        try {
          await peer.setRemoteDescription(signal.sdp);
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          await send("screen-answer", { sessionId, viewerId, sdp: answer });
        } catch {
          setStatus("failed");
        }
      })
      .on("broadcast", { event: "screen-ice" }, async ({ payload }) => {
        const signal = payload as Signal;
        if (signal.sessionId !== sessionId || signal.viewerId !== viewerId || !signal.candidate)
          return;
        await peer.addIceCandidate(signal.candidate).catch(() => {});
      })
      .on("broadcast", { event: "screen-error" }, ({ payload }) => {
        const signal = payload as Signal;
        if (signal.sessionId === sessionId && signal.viewerId === viewerId && !cancelled)
          setStatus("failed");
      });
    const onStatus = (state: string) => {
      if (cancelled) return;
      if (state === "SUBSCRIBED") request();
      if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") setStatus("failed");
    };
    pdv.subscribe(onStatus);

    const retry = setInterval(() => {
      retries += 1;
      if (retries > 6) {
        clearInterval(retry);
        if (!cancelled) setStatus((current) => (current === "live" ? current : "failed"));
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

  return { stream, status };
}
