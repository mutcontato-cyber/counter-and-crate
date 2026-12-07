import { Link, getRouteApi } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  ACTIVE_REQUEST_STATUSES,
  ADJUSTMENT_TYPES,
  adjustmentValue,
  canAuthorize,
} from "@/lib/business";
import { brl, dt, errMsg } from "@/lib/format";
import { ACTION_LABELS } from "@/lib/pdv-model";
import type { PdvData } from "@/lib/pdv-queries";
import type { Tables } from "@/integrations/supabase/types";
import type { AppRole } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
const route = getRouteApi("/_authenticated/pdv");
export function RequestsCenter({
  data,
  company,
  roles,
  permissions,
  operatorName,
}: {
  data: PdvData;
  company: string;
  roles: AppRole[];
  permissions: Tables<"pdv_role_permissions">[];
  operatorName: (id: string) => string;
}) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const requests = data.requests.filter((r) =>
    search.status === "decididas"
      ? !ACTIVE_REQUEST_STATUSES.includes(r.status)
      : ACTIVE_REQUEST_STATUSES.includes(r.status),
  );
  return (
    <section>
      <h2 className="text-xl font-semibold">Central de autorizações</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Descontos, preços, quantidades e cancelamentos, vinculados ao caixa e à versão exata da
        operação.
      </p>
      <div className="my-5 flex gap-2">
        <Button
          variant={search.status === "decididas" ? "outline" : "default"}
          onClick={() => navigate({ search: (p) => ({ ...p, status: "" }) })}
        >
          Pendentes e em análise
        </Button>
        <Button
          variant={search.status === "decididas" ? "default" : "outline"}
          onClick={() => navigate({ search: (p) => ({ ...p, status: "decididas" }) })}
        >
          Decididas
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {requests.map((r) => (
          <RequestCard
            key={r.id}
            request={r}
            data={data}
            company={company}
            allowed={canAuthorize(roles, permissions, r.action)}
            operatorName={operatorName}
          />
        ))}
      </div>
      {!requests.length && (
        <p className="rounded-2xl border bg-card p-12 text-center text-muted-foreground">
          Nenhuma solicitação nesta lista.
        </p>
      )}
    </section>
  );
}
function RequestCard({
  request: r,
  data,
  company,
  allowed,
  operatorName,
}: {
  request: Tables<"pdv_requests">;
  data: PdvData;
  company: string;
  allowed: boolean;
  operatorName: (id: string) => string;
}) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [mode, setMode] = useState("requested");
  const [value, setValue] = useState("");
  const payload = r.payload as Record<string, unknown>;
  const item = payload["item_snapshot"] as Record<string, unknown> | null;
  const original = Number(payload["original_total"] ?? 0);
  let final: number | null = null;
  try {
    if (mode !== "requested" && value !== "")
      final = adjustmentValue(original, mode, Number(value));
    else final = payload["desired_total"] === null ? null : Number(payload["desired_total"]);
  } catch {}
  const session = data.sessions.find((s) => s.id === r.session_id);
  const register = data.registers.find((s) => s.id === session?.register_id)?.name ?? "Caixa";
  const active = ACTIVE_REQUEST_STATUSES.includes(r.status);
  const decision = useMutation({
    mutationFn: async (decision: string) => {
      const custom =
        mode !== "requested" && decision === "approve"
          ? { adjustment_type: mode, value: Number(value) }
          : {};
      const res = await supabase.rpc("pdv_review", {
        p_request: r.id,
        p_decision: decision,
        p_note: note,
        p_payload: custom,
      });
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      qc.invalidateQueries({ queryKey: ["pdv-history", company] });
      toast.success("Solicitação atualizada e sincronizada com o caixa");
    },
    onError: (e) => {
      toast.error(errMsg(e));
      qc.invalidateQueries({ queryKey: ["pdv", company] });
    },
  });
  return (
    <article
      data-testid={`request-${r.id}`}
      className={`rounded-2xl border bg-card p-5 ${active ? "border-warning" : ""}`}
    >
      <div className="flex justify-between gap-2">
        <h3 className="font-semibold">{ACTION_LABELS[r.action] ?? r.action}</h3>
        <span className="rounded bg-muted px-2 py-1 text-xs">
          {r.status === "utilizada" ? "Aprovada e aplicada" : r.status.replace("_", " ")}
        </span>
      </div>
      <p className="mt-2 text-sm">
        {register} · {operatorName(r.requested_by)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {dt(r.requested_at)} · Venda #{r.sale_token.slice(0, 8)} · Revisão {r.revision}
      </p>
      <div className="mt-4 rounded-lg bg-muted p-3 text-sm">
        <strong>{item ? String(item["description"]) : "Atendimento inteiro"}</strong>
        {r.action === "adjustment" ? (
          <>
            <p>Valor original: {brl(original)}</p>
            <p>Valor desejado: {brl(Number(payload["desired_total"]))}</p>
            <p>{ADJUSTMENT_TYPES[payload["adjustment_type"] as keyof typeof ADJUSTMENT_TYPES]}</p>
          </>
        ) : (
          <p>
            Valor: {payload["amount"] !== undefined ? brl(Number(payload["amount"])) : "—"}
            {payload["quantity"] !== undefined ? ` · Quantidade: ${payload["quantity"]}` : ""}
          </p>
        )}
      </div>
      <p className="mt-3 text-sm">
        <strong>Motivo:</strong> {r.reason}
      </p>
      {!!payload["observations"] && (
        <p className="mt-1 text-sm">Observações: {String(payload["observations"])}</p>
      )}
      {r.clarification && (
        <p className="mt-3 rounded bg-warning/10 p-2 text-sm">
          Esclarecimento solicitado: {r.clarification}
        </p>
      )}
      {r.operator_reply && <p className="mt-2 text-sm">Resposta do operador: {r.operator_reply}</p>}
      {!active && (
        <div className="mt-3 border-t pt-3 text-sm">
          <p>
            Responsável: {operatorName(r.decided_by ?? "")} · {dt(r.decided_at)}
          </p>
          <p>Justificativa: {r.decision_note ?? "—"}</p>
          {r.action === "adjustment" && r.status === "aprovada" && (
            <p>
              Valor final autorizado:{" "}
              {brl(
                adjustmentValue(
                  original,
                  String((r.authorized_payload as Record<string, unknown>)["adjustment_type"]),
                  Number((r.authorized_payload as Record<string, unknown>)["value"]),
                ),
              )}
            </p>
          )}
        </div>
      )}
      {active && allowed && (
        <fieldset disabled={decision.isPending} className="mt-4 space-y-3">
          {r.action === "adjustment" && (
            <>
              <Label htmlFor={`request-mode-${r.id}`}>Valor autorizado</Label>
              <select
                id={`request-mode-${r.id}`}
                className="h-10 w-full rounded-md border bg-background px-3"
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value);
                  setValue("");
                }}
              >
                <option value="requested">Aprovar valor solicitado</option>
                <option value="manual">Definir valor final (R$)</option>
                <option value="percent">Aplicar percentual (%)</option>
                <option value="fixed">Aplicar desconto fixo (R$)</option>
              </select>
              {mode !== "requested" && (
                <>
                  <Input
                    aria-label={`Valor autorizado ${r.id}`}
                    type="number"
                    min="0"
                    max={mode === "percent" ? 100 : original}
                    step="0.01"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  />
                  <p className="text-sm">Valor final: {final !== null ? brl(final) : "—"}</p>
                </>
              )}
            </>
          )}
          <Label htmlFor={`request-note-${r.id}`}>Justificativa / pedido de esclarecimento</Label>
          <Input
            id={`request-note-${r.id}`}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Obrigatório para recusar, alterar valor ou esclarecer"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="success"
              disabled={
                decision.isPending ||
                (mode !== "requested" && (final === null || note.trim().length < 3))
              }
              onClick={() => decision.mutate("approve")}
            >
              Aprovar
            </Button>
            <Button
              variant="destructive"
              disabled={note.trim().length < 3}
              onClick={() => decision.mutate("reject")}
            >
              Recusar
            </Button>
            <Button variant="outline" onClick={() => decision.mutate("analysis")}>
              Em análise
            </Button>
            <Button
              variant="outline"
              disabled={note.trim().length < 3}
              onClick={() => decision.mutate("clarify")}
            >
              Solicitar esclarecimentos
            </Button>
          </div>
        </fieldset>
      )}
      {active && !allowed && (
        <p className="mt-4 text-sm text-muted-foreground">
          Seu perfil não pode autorizar esta operação.
        </p>
      )}
      <Button variant="outline" className="mt-4" asChild>
        <Link from="/pdv" to="/pdv" search={(p) => ({ ...p, view: "venda", caixa: r.session_id })}>
          Visualizar caixa
        </Link>
      </Button>
    </article>
  );
}
