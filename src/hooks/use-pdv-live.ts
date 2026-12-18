import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { acquirePdvChannel } from "@/lib/pdv-channel";
export function usePdvLive(company: string) {
  const qc = useQueryClient();
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let subscribed = false;
    const refresh = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        qc.invalidateQueries({ queryKey: ["pdv", company] });
        qc.invalidateQueries({ queryKey: ["pdv-history", company] });
        qc.invalidateQueries({ queryKey: ["business", company] });
        qc.invalidateQueries({ queryKey: ["commercial", company] });
      }, 100);
    };
    const pdv = acquirePdvChannel(company);
    pdv.channel.on("broadcast", { event: "changed" }, refresh);
    const onStatus = (status: string) => {
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") {
          const state = qc.getQueryState(["pdv", company]);
          if (subscribed || (state && Date.now() - state.dataUpdatedAt > 10000)) refresh();
          subscribed = true;
        }
    };
    pdv.subscribe(onStatus);
    const online = () => {
      qc.invalidateQueries({ queryKey: ["pdv", company] });
    };
    const offline = () => setConnected(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      if (timer) clearTimeout(timer);
      pdv.release(onStatus);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [company, qc]);
  return connected;
}
