import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ShieldCheck } from "lucide-react";
import { fiscalConnector } from "@/lib/fiscal-connector.functions";
import { sefazSituation } from "@/lib/sefaz-situation";
import { errMsg } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const COLORS = { ok: "bg-success", warning: "bg-warning", disconnected: "bg-destructive" } as const;

export function SefazStatusDialog({ companyId }: { companyId: string }) {
  const [open, setOpen] = useState(false);
  const call = useServerFn(fiscalConnector);
  const q = useQuery({
    queryKey: ["fiscal_connector", companyId, "producao"],
    queryFn: () => call({ data: { companyId, environment: "producao", action: "status" } }),
    refetchInterval: 30 * 60 * 1000,
    refetchIntervalInBackground: true,
    retry: false,
  });
  const s = q.isPending ? null : sefazSituation(q.data, q.error ? errMsg(q.error) : null);
  return (
    <>
      <button onClick={() => setOpen(true)} className="mt-1 flex items-center gap-1 text-xs underline-offset-2 opacity-80 hover:underline">
        <ShieldCheck className="size-3" /> Situação Sefaz
        <span className={cn("ml-1 inline-block size-2 rounded-full", s ? COLORS[s.level] : "bg-muted-foreground")} aria-hidden="true" />
        <span className="sr-only">{s?.title ?? "Verificando"}</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Situação Sefaz</DialogTitle></DialogHeader>
          {!s ? <p className="text-sm">Verificando…</p> : <div className="space-y-3">
            <div className="flex items-center gap-2 text-lg font-semibold"><span className={cn("size-3 rounded-full", COLORS[s.level])} />{s.title}</div>
            {s.issues.length ? <div className="max-h-[60vh] space-y-3 overflow-y-auto">{s.issues.map((i) => (
              <div key={i.title} className="rounded-md border border-warning/40 bg-warning/5 p-3 text-sm">
                <p className="font-semibold">{i.title}</p>
                <p className="mt-2"><span className="font-medium">Motivo: </span>{i.reason}</p>
                <p className="mt-1"><span className="font-medium">Como resolver: </span>{i.fix}</p>
                <p className="mt-1"><span className="font-medium">O que isso afeta: </span>{i.impact}</p>
              </div>))}</div> : <p className="text-sm text-muted-foreground">Certificado válido e nenhuma pendência.</p>}
            <p className="text-xs text-muted-foreground">Verificado {q.dataUpdatedAt ? `às ${new Date(q.dataUpdatedAt).toLocaleTimeString("pt-BR")}` : "agora"}. Atualiza sozinho a cada 30 minutos.</p>
          </div>}
        </DialogContent>
      </Dialog>
    </>
  );
}
