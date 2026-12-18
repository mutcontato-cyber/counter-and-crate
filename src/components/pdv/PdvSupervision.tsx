import { RequestsCenter } from "./RequestsCenter";
import { useSuspenseQuery } from "@tanstack/react-query";
import { businessQuery } from "@/lib/business-queries";
import { ACTIVE_REQUEST_STATUSES, canAuthorize } from "@/lib/business";
import { useCompany } from "@/hooks/use-company";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { Check, X, Monitor, ShieldCheck, History, ReceiptText, Circle, Square, Play, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { brl, dt, qty, errMsg } from "@/lib/format";
import { cartTotals, ACTION_LABELS, STAGE_LABELS } from "@/lib/pdv-model";
import { pdvHistoryQuery, type PdvData } from "@/lib/pdv-queries";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  deleteRecording,
  listRecordings,
  recordingVideoUrl,
  useAppPresence,
  useScreenViewer,
  type ScreenRecording,
} from "@/lib/screen-share";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
const route = getRouteApi("/_authenticated/pdv");
export function PdvSupervision({
  data,
  supervisor,
  company,
  userId,
  operatorName,
  onReceipt,
}: {
  data: PdvData;
  supervisor: boolean;
  company: string;
  userId: string;
  operatorName: (id: string) => string;
  onReceipt: (id: string) => void;
}) {
  const ctx = useCompany();
  const { data: businessData } = useSuspenseQuery(businessQuery(company));
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [cancel, setCancel] = useState("");
  const [viewing, setViewing] = useState<{ sessionId: string; label: string } | null>(null);
  const viewer = useScreenViewer(viewing?.sessionId ?? null);
  const { online: appOnline, recording: appRecording, controlRecording } = useAppPresence();
  const recordings = useQuery({
    queryKey: ["screen-recordings"],
    queryFn: listRecordings,
    refetchInterval: 30000,
    enabled: search.view === "monitoramento",
  });
  const [playing, setPlaying] = useState<{ recording: ScreenRecording; url: string } | null>(null);
  const [reason, setReason] = useState("");
  const decision = useMutation({
    mutationFn: async ({ id, approve }: { id: string; approve: boolean }) => {
      const { error } = await supabase.rpc("pdv_decide", {
        p_request: id,
        p_approve: approve,
        p_note: notes[id] ?? "",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      qc.invalidateQueries({ queryKey: ["pdv-history", company] });
      toast.success("Decisão registrada e sincronizada com o caixa");
    },
    onError: (e) => {
      toast.error(errMsg(e));
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      qc.invalidateQueries({ queryKey: ["pdv-history", company] });
    },
  });
  const requestCancellation = useMutation({
    mutationFn: async () => {
      const r = await supabase.rpc("pdv_request_sale_cancel", { p_sale: cancel, p_reason: reason });
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      setCancel("");
      setReason("");
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      toast.success("Cancelamento enviado à central de autorizações");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const cancelSale = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("pdv_cancel_sale", { p_sale: cancel, p_reason: reason });
      if (error) throw error;
    },
    onSuccess: () => {
      setCancel("");
      setReason("");
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      qc.invalidateQueries({ queryKey: ["pdv-history", company] });
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Venda cancelada e estoque devolvido");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const history = useQuery({
    ...pdvHistoryQuery(company, search),
    enabled: search.view === "historico",
  });
  const registerName = (sessionId: string) => {
    const session = data.sessions.find((s) => s.id === sessionId);
    return data.registers.find((r) => r.id === session?.register_id)?.name ?? "Caixa";
  };
  const dateMatches = (date: string) => {
    const day = new Date(date).toLocaleDateString("sv-SE");
    return (!search.from || day >= search.from) && (!search.to || day <= search.to);
  };
  if (search.view === "monitoramento" && supervisor)
    return (
      <section>
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Monitoramento dos caixas</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Estado real dos atendimentos, atualizado a cada operação confirmada.
            </p>
          </div>
          <span className="rounded-full bg-success/10 px-3 py-1 text-xs text-success">
            {data.sessions.filter((s) => s.status === "aberto").length} caixas abertos
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {data.registers.map((reg) => {
            const session = data.sessions.find(
              (s) => s.register_id === reg.id && s.status === "aberto",
            );
            const cart = data.carts.find((c) => c.session_id === session?.id);
            const total = cartTotals(cart?.items ?? [], cart?.discount ?? 0, cart?.surcharge ?? 0);
            const pending = data.requests.filter(
              (r) => r.session_id === session?.id && ACTIVE_REQUEST_STATUSES.includes(r.status),
            );
            return (
              <article key={reg.id} className="rounded-2xl border bg-card p-5 shadow-card">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">{reg.name}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{reg.stores?.name}</p>
                  </div>
                  <Monitor
                    className={`size-5 ${session ? "text-success" : "text-muted-foreground"}`}
                  />
                </div>
                <p className="mt-5 text-sm font-medium">
                  {session ? operatorName(session.operator_id) : "Sem operador"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {session ? STAGE_LABELS[cart?.stage ?? "aguardando"] : "Caixa fechado"}
                </p>
                <div className="my-5 flex items-end justify-between">
                  <p className="text-3xl font-bold tabular">{brl(total.total)}</p>
                  <p className="text-xs text-muted-foreground">
                    {total.lines} itens · {qty(total.units)} un.
                  </p>
                </div>
                <p
                  className={`mb-2 text-xs ${cart?.last_seen_at && Date.now() - new Date(cart.last_seen_at).getTime() < 60000 ? "text-success" : "text-muted-foreground"}`}
                >
                  {session
                    ? cart?.last_seen_at &&
                      Date.now() - new Date(cart.last_seen_at).getTime() < 60000
                      ? "Operador conectado recentemente"
                      : "Sem sinal recente do operador"
                    : "Sessão encerrada"}
                </p>
                <p className="mb-4 text-xs text-muted-foreground">
                  Última operação: {dt(cart?.updated_at ?? session?.opened_at)}
                </p>
                {pending.length > 0 && (
                  <p className="mb-4 rounded-lg bg-warning/15 p-2 text-xs font-semibold">
                    {pending.length} solicitação pendente
                  </p>
                )}
                {session ? (
                  <div className="grid gap-2">
                    <Button
                      className="w-full"
                      onClick={() =>
                        setViewing({
                          sessionId: session.operator_id,
                          label: `${reg.name} · ${operatorName(session.operator_id)}`,
                        })
                      }
                    >
                      <Monitor /> Ver tela do computador
                      {appOnline.has(session.operator_id) ? " · aplicativo conectado" : ""}
                    </Button>
                    {appRecording.has(session.operator_id) ? (
                      <Button
                        variant="destructive"
                        className="w-full"
                        onClick={() => {
                          controlRecording(session.operator_id, false);
                          toast.success("Gravação encerrada; o vídeo aparece abaixo em instantes.");
                          setTimeout(() => recordings.refetch(), 4000);
                        }}
                      >
                        <Square /> Parar gravação da tela
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        className="w-full"
                        disabled={!appOnline.has(session.operator_id)}
                        onClick={() => {
                          controlRecording(session.operator_id, true);
                          toast.success("Gravando a tela do operador até você parar ou o aplicativo fechar.");
                        }}
                      >
                        <Circle className="text-destructive" /> Gravar tela do computador
                      </Button>
                    )}
                    <Button variant="outline" className="w-full" asChild>
                      <Link
                        from="/pdv"
                        to="/pdv"
                        search={(p) => ({ ...p, view: "venda", caixa: session.id })}
                      >
                        Visualizar caixa
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" className="w-full" disabled>
                    Caixa fechado
                  </Button>
                )}
              </article>
            );
          })}
        </div>
        {!data.registers.length && (
          <p className="py-10 text-center text-muted-foreground">
            Nenhum caixa cadastrado nesta empresa.
          </p>
        )}
        <div className="mt-8">
          <h3 className="text-base font-semibold">Gravações de tela</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Somente administradores veem. Cada gravação é apagada automaticamente após 5 dias.
          </p>
          <div className="mt-4 grid gap-3">
            {(recordings.data ?? []).map((recording) => (
              <article
                key={recording.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-card"
              >
                <div>
                  <p className="text-sm font-medium">{operatorName(recording.operatorId)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {dt(recording.startedAt)} até {dt(recording.endedAt)} ·{" "}
                    {(recording.sizeBytes / 1048576).toFixed(1)} MB
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={async () => {
                      try {
                        setPlaying({ recording, url: await recordingVideoUrl(recording.id) });
                      } catch {
                        toast.error("Não foi possível abrir a gravação.");
                      }
                    }}
                  >
                    <Play /> Assistir
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      await deleteRecording(recording.id).catch(() => {});
                      recordings.refetch();
                    }}
                  >
                    <Trash2 /> Apagar
                  </Button>
                </div>
              </article>
            ))}
            {recordings.isSuccess && !recordings.data.length && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhuma gravação guardada.
              </p>
            )}
          </div>
        </div>
        <Dialog
          open={!!playing}
          onOpenChange={(open) => {
            if (!open && playing) {
              URL.revokeObjectURL(playing.url);
              setPlaying(null);
            }
          }}
        >
          <DialogContent className="max-w-5xl">
            <DialogHeader>
              <DialogTitle>
                Gravação — {playing ? operatorName(playing.recording.operatorId) : ""} ·{" "}
                {playing ? dt(playing.recording.startedAt) : ""}
              </DialogTitle>
            </DialogHeader>
            {playing && <video src={playing.url} controls autoPlay className="w-full rounded-lg bg-black" />}
          </DialogContent>
        </Dialog>
        <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
          <DialogContent className="max-w-5xl">
            <DialogHeader>
              <DialogTitle>Tela ao vivo — {viewing?.label}</DialogTitle>
            </DialogHeader>
            {viewer.status === "live" && viewer.frameUrl ? (
              <img src={viewer.frameUrl} alt="Tela do computador do operador" className="w-full rounded-lg bg-black" />
            ) : (
              <div className="grid h-72 place-items-center rounded-lg bg-muted text-center text-sm text-muted-foreground">
                <p className="max-w-md px-6">
                  {viewer.status === "failed"
                    ? `Não foi possível conectar à tela (${viewer.detail || "sem resposta do aplicativo"}). Confirme que o operador está no aplicativo MutPDV Caixa atualizado (v1.2.0 ou mais novo), logado e com internet na loja.`
                    : `Conectando à tela do computador do operador… ${viewer.detail ? `(${viewer.detail})` : ""}`}
                </p>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Visualização ao vivo da tela inteira do computador do caixa.
            </p>
          </DialogContent>
        </Dialog>
      </section>
    );
  if (search.view === "solicitacoes" && supervisor)
    return (
      <RequestsCenter
        data={data}
        company={company}
        roles={ctx.roles}
        permissions={businessData.permissions}
        operatorName={operatorName}
      />
    );
  const sales = (history.data?.sales ?? []).filter(
    (s) =>
      (supervisor || s.operator_id === userId) &&
      (!search.operator || s.operator_id === search.operator) &&
      (!search.caixa || s.session_id === search.caixa) &&
      (!search.status || s.status === search.status) &&
      dateMatches(s.created_at),
  );
  const events = (history.data?.events ?? []).filter(
    (e) =>
      (!search.operator || e.user_id === search.operator) &&
      (!search.caixa || e.session_id === search.caixa) &&
      (!search.action || e.action === search.action) &&
      dateMatches(e.created_at),
  );
  const filter = (key: "operator" | "caixa" | "action" | "status" | "from" | "to", value: string) =>
    navigate({ search: (p) => ({ ...p, [key]: value, page: 0 }) });
  return (
    <section>
      <h2 className="mb-2 text-xl font-semibold">Histórico do Frente de Caixa</h2>
      <p className="mb-5 text-sm text-muted-foreground">
        {supervisor ? "Vendas e ações da empresa." : "Suas próprias vendas e operações."} Os
        registros de auditoria não podem ser editados pelo operador.
      </p>
      <div className="mb-6 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <Label htmlFor="history-operator">Operador</Label>
          <select
            id="history-operator"
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={search.operator}
            onChange={(e) => filter("operator", e.target.value)}
          >
            <option value="">Todos permitidos</option>
            {data.employees.map((e) => (
              <option key={e.user_id} value={e.user_id}>
                {e.name}
              </option>
            ))}
            <option value={userId}>Meu usuário</option>
          </select>
        </div>
        <div>
          <Label htmlFor="history-register">Sessão de caixa</Label>
          <select
            id="history-register"
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={search.caixa}
            onChange={(e) => filter("caixa", e.target.value)}
          >
            <option value="">Todas permitidas</option>
            {data.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {registerName(s.id)} · {dt(s.opened_at)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="history-action">Operação</Label>
          <select
            id="history-action"
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={search.action}
            onChange={(e) => filter("action", e.target.value)}
          >
            <option value="">Todas</option>
            {Object.entries(ACTION_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="history-status">Status da venda</Label>
          <select
            id="history-status"
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={search.status}
            onChange={(e) => filter("status", e.target.value)}
          >
            <option value="">Todos</option>
            <option value="finalizada">Finalizada</option>
            <option value="cancelada">Cancelada</option>
          </select>
        </div>
        <div>
          <Label htmlFor="history-from">De</Label>
          <Input
            id="history-from"
            type="date"
            value={search.from}
            onChange={(e) => filter("from", e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="history-to">Até</Label>
          <Input
            id="history-to"
            type="date"
            value={search.to}
            onChange={(e) => filter("to", e.target.value)}
          />
        </div>
      </div>
      <div className="mb-6 overflow-x-auto rounded-xl border bg-card">
        <h3 className="flex items-center gap-2 p-4 font-semibold">
          <ReceiptText className="size-4" /> Vendas
        </h3>
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-3">Venda / horário</th>
              <th className="p-3">Caixa / operador</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Total</th>
              <th className="p-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {sales.map((s) => (
              <tr key={s.id} className="border-t">
                <td className="p-3">
                  #{s.id.slice(0, 8).toUpperCase()}
                  <p className="mt-1 text-xs text-muted-foreground">{dt(s.created_at)}</p>
                </td>
                <td className="p-3">
                  {registerName(s.session_id)}
                  <p className="text-xs text-muted-foreground">{operatorName(s.operator_id)}</p>
                </td>
                <td className="p-3">
                  <span className={s.status === "cancelada" ? "text-destructive" : "text-success"}>
                    {s.status}
                  </span>
                </td>
                <td className="p-3 text-right tabular">{brl(s.total)}</td>
                <td className="p-3">
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => onReceipt(s.id)}>
                      Comprovante
                    </Button>
                    {!supervisor && s.operator_id === userId && s.status === "finalizada" && (
                      <Button variant="outline" size="sm" onClick={() => setCancel(s.id)}>
                        Solicitar cancelamento
                      </Button>
                    )}
                    {supervisor &&
                      canAuthorize(ctx.roles, businessData.permissions, "cancel_sale") &&
                      s.status === "finalizada" && (
                        <Button
                          variant="ghost"
                          className="text-destructive"
                          size="sm"
                          onClick={() => setCancel(s.id)}
                        >
                          Cancelar venda
                        </Button>
                      )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!sales.length && (
          <p className="p-6 text-sm text-muted-foreground">
            Nenhuma venda para os filtros selecionados.
          </p>
        )}
      </div>
      {cancel && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (supervisor) cancelSale.mutate();
            else requestCancellation.mutate();
          }}
          className="mb-6 rounded-xl border border-destructive bg-card p-4"
        >
          <Label htmlFor="cancel-sale-reason">
            Motivo do cancelamento da venda #{cancel.slice(0, 8)}
          </Label>
          <Input
            id="cancel-sale-reason"
            required
            minLength={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="my-3"
          />
          <p className="mb-3 text-xs text-muted-foreground">
            Os produtos serão devolvidos ao estoque. Isso não estorna pagamentos bancários.
          </p>
          <Button
            variant="destructive"
            disabled={cancelSale.isPending || requestCancellation.isPending}
            type="submit"
          >
            {supervisor ? "Confirmar cancelamento da venda" : "Enviar solicitação de cancelamento"}
          </Button>
          <Button className="ml-2" variant="outline" type="button" onClick={() => setCancel("")}>
            Voltar
          </Button>
        </form>
      )}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <h3 className="flex items-center gap-2 p-4 font-semibold">
          <History className="size-4" /> Auditoria das operações
        </h3>
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-3">Horário</th>
              <th className="p-3">Operação</th>
              <th className="p-3">Caixa</th>
              <th className="p-3">Responsável</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className="border-t">
                <td className="p-3 text-xs">{dt(e.created_at)}</td>
                <td className="p-3">{ACTION_LABELS[e.action] ?? e.action}</td>
                <td className="p-3">{registerName(e.session_id)}</td>
                <td className="p-3">{operatorName(e.user_id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!events.length && (
          <p className="p-6 text-sm text-muted-foreground">
            Nenhuma operação para os filtros selecionados.
          </p>
        )}
      </div>
      <div className="mt-6 rounded-xl border bg-card p-4">
        <h3 className="mb-3 font-semibold">Movimentações de dinheiro</h3>
        {(history.data?.movements ?? [])
          .filter(
            (m) =>
              (!search.caixa || m.session_id === search.caixa) &&
              (!search.operator || m.created_by === search.operator) &&
              dateMatches(m.created_at),
          )
          .map((m) => (
            <p key={m.id} className="border-b py-2 text-sm">
              {dt(m.created_at)} · {registerName(m.session_id)} · {m.type} ·{" "}
              <strong>{brl(m.amount)}</strong> · {m.reason}
            </p>
          ))}
      </div>
      <div className="mt-4 flex items-center justify-between">
        <Button
          variant="outline"
          disabled={search.page === 0}
          onClick={() => navigate({ search: (p) => ({ ...p, page: Math.max(0, p.page - 1) }) })}
        >
          Página anterior
        </Button>
        <span className="text-xs text-muted-foreground">
          Página {search.page + 1} · até 100 registros por lista
        </span>
        <Button
          variant="outline"
          disabled={!history.data?.has_more}
          onClick={() => navigate({ search: (p) => ({ ...p, page: p.page + 1 }) })}
        >
          Próxima página
        </Button>
      </div>
    </section>
  );
}
