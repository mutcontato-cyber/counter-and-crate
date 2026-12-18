import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * Canal realtime privado único do PDV por empresa (pdv:<company>).
 *
 * É o canal que as políticas do banco autorizam; outros tópicos privados
 * são recusados na entrada. Por isso a atualização ao vivo do caixa e a
 * sinalização da tela do operador compartilham este canal, cada um com
 * seus eventos de broadcast. Um gerenciador com contagem de referências
 * garante uma única assinatura por empresa na página.
 */
type Entry = {
  channel: RealtimeChannel;
  refs: number;
  subscribed: boolean;
  status: string;
  listeners: Set<(status: string) => void>;
};

const entries = new Map<string, Entry>();

export function acquirePdvChannel(company: string) {
  let entry = entries.get(company);
  if (!entry) {
    entry = {
      channel: supabase.channel(`pdv:${company}`, {
        config: { private: true, broadcast: { self: false } },
      }),
      refs: 0,
      subscribed: false,
      status: "closed",
      listeners: new Set(),
    };
    entries.set(company, entry);
  }
  entry.refs += 1;
  const current = entry;

  return {
    channel: current.channel,
    /** Assina uma única vez; avisa o estado atual e as mudanças seguintes. */
    subscribe(onStatus?: (status: string) => void) {
      if (onStatus) {
        current.listeners.add(onStatus);
        if (current.status !== "closed") onStatus(current.status);
      }
      if (!current.subscribed) {
        current.subscribed = true;
        current.channel.subscribe((status) => {
          current.status = status;
          current.listeners.forEach((listener) => listener(status));
        });
      }
    },
    release(onStatus?: (status: string) => void) {
      if (onStatus) current.listeners.delete(onStatus);
      current.refs -= 1;
      if (current.refs <= 0) {
        entries.delete(company);
        void supabase.removeChannel(current.channel);
      }
    },
  };
}
