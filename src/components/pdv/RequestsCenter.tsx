import { Link, getRouteApi } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  ACTIVE_REQUEST_STATUSES,
  adjustmentValue,
  canAuthorize,
} from "@/lib/business";
import { brl, dt, errMsg, qty } from "@/lib/format";
import { analyzeDiscount } from "@/lib/discount-analysis";
import { RegisterBadge } from "./RegisterBadge";
import { StandbyCustomers } from "./StandbyCustomers";
import { revertDiscount as revertDiscountFn } from "@/lib/discount-revert.functions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  const pricing = useQuery({
    queryKey: ["pdv-request-pricing", company],
    queryFn: async () => {
      const [costs, products, finance] = await Promise.all([
        supabase.from("product_costs").select("product_id, cost").eq("company_id", company),
        supabase
          .from("products")
          .select("id, pricing_tax_percent, uses_default_tax")
          .eq("company_id", company),
        supabase
          .from("company_finance_settings")
          .select("default_tax_percent")
          .eq("company_id", company)
          .maybeSingle(),
      ]);
      return {
        costs: new Map((costs.data ?? []).map((c) => [c.product_id, Number(c.cost)])),
        taxes: new Map(
          (products.data ?? []).map((prod) => [
            prod.id,
            prod.uses_default_tax
              ? Number(finance.data?.default_tax_percent ?? 0)
              : Number(prod.pricing_tax_percent ?? 0),
          ]),
        ),
        defaultTax: Number(finance.data?.default_tax_percent ?? 0),
      };
    },
  });
  return (
    <section>
      <h2 className="text-xl font-semibold">Central de autorizações</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Descontos, preços, quantidades e cancelamentos, vinculados ao caixa e à versão exata da
        operação.
      </p>
      <div className="mt-5">
        <StandbyCustomers
          company={company}
          operatorName={operatorName}
          registerName={(sessionId) => {
            const session = data.sessions.find((x) => x.id === sessionId);
            return data.registers.find((x) => x.id === session?.register_id)?.name ?? "Caixa";
          }}
        />
      </div>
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
            pricing={pricing.data}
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
type PricingData = {
  costs: Map<string, number>;
  taxes: Map<string, number>;
  defaultTax: number;
};

function RequestCard({
  request: r,
  data,
  company,
  allowed,
  operatorName,
  pricing,
}: {
  request: Tables<"pdv_requests">;
  data: PdvData;
  company: string;
  allowed: boolean;
  operatorName: (id: string) => string;
  pricing?: PricingData | undefined;
}) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [notePreset, setNotePreset] = useState("");
  const [confirming, setConfirming] = useState<"discount" | "sale" | null>(null);
  const [editDiscount, setEditDiscount] = useState<string | null>(null);
  const [editNote, setEditNote] = useState("");
  const [customDiscount, setCustomDiscount] = useState<string | null>(null);
  const payload = r.payload as Record<string, unknown>;
  const item = payload["item_snapshot"] as Record<string, unknown> | null;
  const original = Number(payload["original_total"] ?? 0);
  const session = data.sessions.find((s) => s.id === r.session_id);
  const register = data.registers.find((s) => s.id === session?.register_id)?.name ?? "Caixa";
  // Análise de margem: produto, valor, lucro por venda e desconto máximo
  // sem prejuízo, para o administrador decidir a autorização.
  const cart = data.carts.find((c) => c.session_id === r.session_id);
  const cartItem =
    cart?.items.find((i) => i.id === String(item?.["id"] ?? payload["item_id"] ?? "")) ??
    cart?.items.find((i) => i.description === String(item?.["description"] ?? ""));
  const productId = String(item?.["product_id"] ?? cartItem?.product_id ?? "");
  const quantity = Number(item?.["quantity"] ?? cartItem?.quantity ?? 0);
  const unitPrice = Number(item?.["unit_price"] ?? cartItem?.unit_price ?? 0);
  const lineOriginal =
    r.action === "adjustment"
      ? original
      : quantity > 0
        ? Math.round(quantity * unitPrice * 100) / 100 - Number(item?.["discount"] ?? cartItem?.discount ?? 0)
        : 0;
  const unitCost = pricing?.costs.get(productId);
  const requestedDiscount =
    r.action === "adjustment"
      ? Math.max(0, original - Number(payload["desired_total"] ?? original))
      : Number(payload["amount"] ?? 0);
  const analysis =
    pricing && unitCost != null && quantity > 0 && lineOriginal > 0
      ? analyzeDiscount({
          original: lineOriginal,
          costTotal: unitCost * quantity,
          taxPercent: pricing.taxes.get(productId) ?? pricing.defaultTax,
          requestedDiscount,
        })
      : null;
  const approvedDiscount =
    customDiscount === null ? requestedDiscount : Math.max(0, Number(customDiscount) || 0);
  const discountChanged = Math.abs(approvedDiscount - requestedDiscount) > 0.004;
  const approvedAnalysis =
    analysis && pricing && unitCost != null
      ? analyzeDiscount({
          original: lineOriginal,
          costTotal: unitCost * quantity,
          taxPercent: pricing.taxes.get(productId) ?? pricing.defaultTax,
          requestedDiscount: approvedDiscount,
        })
      : null;
  const active = ACTIVE_REQUEST_STATUSES.includes(r.status);
  const decision = useMutation({
    mutationFn: async (decision: string) => {
      const custom =
        discountChanged && decision === "approve" && r.action === "adjustment"
          ? { adjustment_type: "fixed", value: approvedDiscount }
          : {};
      const res = await supabase.rpc("pdv_review", {
        p_request: r.id,
        p_decision: decision,
        p_note:
          note.trim() ||
          (discountChanged && decision === "approve"
            ? `Desconto ajustado pelo administrador: pedido ${brl(requestedDiscount)}, aprovado ${brl(approvedDiscount)}.`
            : note),
        p_payload: custom,
      });
      if (res.error) throw res.error;
      if (discountChanged && decision === "approve" && r.action === "discount") {
        await revertDiscountFn({
          data: { companyId: company, requestId: r.id, discount: approvedDiscount },
        });
      }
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
  const relatedSale = data.sales.find(
    (sale) =>
      sale.session_id === r.session_id &&
      sale.status === "finalizada" &&
      new Date(sale.created_at).getTime() >= new Date(r.requested_at).getTime() - 60000,
  );
  const cartStillOpen = cart && cart.sale_token === r.sale_token;
  const revertDiscount = useMutation({
    mutationFn: async () => revertDiscountFn({ data: { companyId: company, requestId: r.id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      toast.success("Desconto anulado: o caixa voltou ao valor original");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const applyDiscount = useMutation({
    mutationFn: async () =>
      revertDiscountFn({
        data: {
          companyId: company,
          requestId: r.id,
          discount: Math.max(0, Number(editDiscount) || 0),
          note: editNote || undefined,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      toast.success("Desconto alterado no caixa em tempo real");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const cancelSale = useMutation({
    mutationFn: async () => {
      if (!relatedSale) throw new Error("Venda finalizada não encontrada para esta solicitação.");
      const res = await supabase.rpc("pdv_cancel_sale", {
        p_sale: relatedSale.id,
        p_reason: "Venda anulada pelo administrador na Central de autorizações",
      });
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      qc.invalidateQueries({ queryKey: ["pdv-history", company] });
      qc.invalidateQueries({ queryKey: ["stock"] });
      toast.success("Venda anulada e produtos devolvidos ao estoque");
    },
    onError: (e) => toast.error(errMsg(e)),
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
      <p className="mt-2 flex items-center gap-2 text-sm">
        <RegisterBadge name={register} id={session?.register_id} /> {operatorName(r.requested_by)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {dt(r.requested_at)} · Venda #{r.sale_token.slice(0, 8)} · Revisão {r.revision}
      </p>
      <div className="mt-4 rounded-lg bg-muted p-3 text-sm">
        <strong>{item ? String(item["description"]) : "Atendimento inteiro"}</strong>
        {(r.action === "adjustment" || r.action === "discount") && lineOriginal > 0 ? (
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md bg-background/70 p-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Valor do produto{quantity > 0 ? ` (${qty(quantity)} × ${brl(unitPrice)})` : ""}
              </p>
              <p className="mt-1 text-lg font-bold tabular">{brl(lineOriginal)}</p>
            </div>
            <div className="rounded-md border border-warning/60 bg-warning/15 p-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Desconto pedido</p>
              <p className="mt-1 text-lg font-bold tabular">{brl(requestedDiscount)}</p>
            </div>
            <div className="rounded-md bg-background/70 p-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Cliente pagaria</p>
              <p className="mt-1 text-lg font-bold tabular">{brl(lineOriginal - requestedDiscount)}</p>
            </div>
          </div>
        ) : r.action === "adjustment" ? (
          <p className="mt-1">
            Valor original: {brl(original)} · desejado: {brl(Number(payload["desired_total"]))}
          </p>
        ) : (
          <p className="mt-1">
            Valor: {payload["amount"] !== undefined ? brl(Number(payload["amount"])) : "—"}
            {payload["quantity"] !== undefined ? ` · Quantidade: ${payload["quantity"]}` : ""}
          </p>
        )}
      </div>
      {(r.action === "adjustment" || r.action === "discount") &&
        (analysis ? (
          <div
            className={`mt-3 rounded-lg border p-3 text-sm ${
              analysis.withinMargin
                ? "border-success/40 bg-success/5"
                : "border-destructive/40 bg-destructive/5"
            }`}
          >
            <p className="font-semibold">
              {analysis.withinMargin
                ? `Pode aprovar: ainda sobra ${brl(analysis.profitAfter)} de lucro`
                : `Não cabe: faltariam ${brl(Math.abs(analysis.profitAfter))} (prejuízo)`}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Lucro da venda", value: analysis.profit, good: analysis.profit >= 0 },
                {
                  label: "Se aprovar o pedido",
                  value: analysis.profitAfter,
                  good: analysis.profitAfter >= 0,
                },
                {
                  label: "Máximo sem prejuízo",
                  value: analysis.maxDiscount,
                  good: analysis.withinMargin,
                },
              ].map((box) => (
                <div
                  key={box.label}
                  className={`rounded-md border p-2 ${
                    box.good
                      ? "border-success/50 bg-success/15 text-success"
                      : "border-destructive/50 bg-destructive/15 text-destructive"
                  }`}
                >
                  <p className="text-[11px] uppercase tracking-wide opacity-80">{box.label}</p>
                  <p className="mt-1 font-bold tabular">{brl(box.value)}</p>
                </div>
              ))}
            </div>
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="cursor-pointer">Como foi calculado</summary>
              <p className="mt-1 leading-5">
                Custo {qty(quantity)} × {brl(unitCost ?? 0)} = {brl(analysis.costTotal)} · imposto{" "}
                {analysis.taxPercent.toLocaleString("pt-BR")}% sobre a venda · margem atual{" "}
                {analysis.marginPercent.toLocaleString("pt-BR")}% · preço mínimo sem prejuízo{" "}
                {brl(analysis.breakEvenPrice)}.
              </p>
            </details>
          </div>
        ) : (
          <p className="mt-3 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            Sem custo cadastrado para este produto: não dá para calcular se o desconto cabe na
            margem.
          </p>
        ))}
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
          {allowed && r.action === "adjustment" && ["aprovada", "utilizada"].includes(r.status) && cartStillOpen && (
            <div className="mt-3 rounded-lg border p-3">
              <Label htmlFor={`edit-discount-${r.id}`}>Alterar o desconto aplicado (R$)</Label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Input
                  id={`edit-discount-${r.id}`}
                  type="number"
                  min="0"
                  max={lineOriginal || original}
                  step="0.01"
                  className="w-36 text-base font-semibold"
                  value={editDiscount ?? Number(cartItem?.discount ?? requestedDiscount).toFixed(2)}
                  onChange={(e) => setEditDiscount(e.target.value)}
                />
                {analysis && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setEditDiscount(analysis.maxDiscount.toFixed(2))}>
                    Máximo sem prejuízo {brl(analysis.maxDiscount)}
                  </Button>
                )}
                <select
                  aria-label="Justificativa da alteração"
                  className="h-10 rounded-md border bg-background px-3"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                >
                  <option value="">Justificativa (opcional)</option>
                  <option>Desconto ajustado para caber na margem</option>
                  <option>Cliente fiel / compra frequente</option>
                  <option>Compra em quantidade</option>
                  <option>Produto em promoção / queima de estoque</option>
                  <option>Preço anunciado ou combinado antes</option>
                  <option>Compensação por problema no atendimento</option>
                  <option>Autorizado pela gerência</option>
                </select>
                <Button
                  size="sm"
                  disabled={applyDiscount.isPending || editDiscount === null}
                  onClick={() => applyDiscount.mutate()}
                >
                  Aplicar novo desconto
                </Button>
              </div>
              {analysis && editDiscount !== null && (
                <p className="mt-2 text-sm">
                  Cliente paga <strong>{brl((lineOriginal || original) - (Number(editDiscount) || 0))}</strong>
                  {(() => {
                    const profit = analysis.profit - (Number(editDiscount) || 0) * (1 - analysis.taxPercent / 100);
                    return profit >= 0 ? (
                      <> · sobra <strong className="text-success">{brl(profit)}</strong> de lucro</>
                    ) : (
                      <span className="font-semibold text-destructive"> · prejuízo de {brl(Math.abs(profit))}</span>
                    );
                  })()}
                </p>
              )}
            </div>
          )}
          {allowed && r.action === "adjustment" && ["aprovada", "utilizada"].includes(r.status) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {cartStillOpen && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={revertDiscount.isPending}
                  onClick={() => setConfirming("discount")}
                >
                  Anular desconto (volta ao valor original)
                </Button>
              )}
              {relatedSale && (
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={cancelSale.isPending}
                  onClick={() => setConfirming("sale")}
                >
                  Anular venda (volta ao estoque)
                </Button>
              )}
              {!cartStillOpen && !relatedSale && (
                <p className="text-xs text-muted-foreground">
                  Caixa já fechou esta operação sem finalizar a venda: nada a anular.
                </p>
              )}
            </div>
          )}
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
          {(r.action === "adjustment" || r.action === "discount") && (
            <div className="rounded-lg border p-3">
              <Label htmlFor={`request-discount-${r.id}`}>Desconto que você vai aprovar (R$)</Label>
              <div className="mt-2 flex items-center gap-2">
                <Input
                  id={`request-discount-${r.id}`}
                  type="number"
                  min="0"
                  max={lineOriginal || original}
                  step="0.01"
                  className="w-36 text-base font-semibold"
                  value={customDiscount ?? requestedDiscount.toFixed(2)}
                  onChange={(e) => setCustomDiscount(e.target.value)}
                />
                <div className="flex flex-wrap gap-1">
                  <Button type="button" size="sm" variant="outline" onClick={() => setCustomDiscount(requestedDiscount.toFixed(2))}>
                    Pedido {brl(requestedDiscount)}
                  </Button>
                  {analysis && (
                    <Button type="button" size="sm" variant="outline" onClick={() => setCustomDiscount(analysis.maxDiscount.toFixed(2))}>
                      Máximo sem prejuízo {brl(analysis.maxDiscount)}
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="outline" onClick={() => setCustomDiscount((requestedDiscount / 2).toFixed(2))}>
                    Metade {brl(requestedDiscount / 2)}
                  </Button>
                </div>
              </div>
              <p className="mt-2 text-sm">
                Cliente paga <strong>{brl((lineOriginal || original) - approvedDiscount)}</strong>
                {approvedAnalysis &&
                  (approvedAnalysis.profitAfter >= 0 ? (
                    <> · sobra <strong>{brl(approvedAnalysis.profitAfter)}</strong> de lucro</>
                  ) : (
                    <span className="font-semibold text-destructive">
                      {" "}· prejuízo de {brl(Math.abs(approvedAnalysis.profitAfter))}
                    </span>
                  ))}
                {discountChanged && <> · (pedido era {brl(requestedDiscount)})</>}
              </p>
            </div>
          )}
          <Label htmlFor={`request-note-preset-${r.id}`}>Justificativa (só para recusar ou pedir esclarecimento)</Label>
          <select
            id={`request-note-preset-${r.id}`}
            className="h-10 w-full rounded-md border bg-background px-3"
            value={notePreset}
            onChange={(e) => {
              setNotePreset(e.target.value);
              if (e.target.value !== "__custom") setNote(e.target.value);
            }}
          >
            <option value="">Para aprovar não precisa — escolha só se for recusar</option>
            <optgroup label="Para recusar">
              <option>Desconto acima da margem do produto</option>
              <option>Produto já está em promoção</option>
              <option>Política da loja não permite este desconto</option>
              <option>Valor não confere com o produto</option>
            </optgroup>
            <optgroup label="Pedir esclarecimento">
              <option>Qual o motivo do desconto?</option>
              <option>Confirme o produto e o valor com o cliente</option>
              <option>Envie mais detalhes da operação</option>
            </optgroup>
            <option value="__custom">Outra (escrever)</option>
          </select>
          {notePreset === "__custom" && (
            <Input
              id={`request-note-${r.id}`}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Escreva a justificativa"
              autoFocus
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="success"
              disabled={decision.isPending}
              onClick={() => decision.mutate("approve")}
            >
              {r.action === "adjustment" || r.action === "discount"
                ? `Aprovar desconto de ${brl(approvedDiscount)}`
                : "Aprovar"}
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
      <AlertDialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirming === "discount" ? "Anular o desconto?" : "Anular a venda?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirming === "discount"
                ? "O produto volta ao valor original, sem desconto, na tela do operador agora mesmo."
                : `A venda${relatedSale ? ` de ${brl(relatedSale.total)}` : ""} será cancelada e os produtos voltam ao estoque. Isso não estorna pagamentos bancários.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirming === "discount") revertDiscount.mutate();
                else cancelSale.mutate();
                setConfirming(null);
              }}
            >
              {confirming === "discount" ? "Anular desconto" : "Anular venda"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Button variant="outline" className="mt-4" asChild>
        <Link from="/pdv" to="/pdv" search={(p) => ({ ...p, view: "venda", caixa: r.session_id })}>
          Visualizar caixa
        </Link>
      </Button>
    </article>
  );
}
