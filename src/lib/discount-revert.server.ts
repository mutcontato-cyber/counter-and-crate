import type { BridgeContext } from "./cloud-bridge.server";
import { revertDiscountInput } from "./discount-revert.inputs";

/**
 * Anula um desconto já aprovado: o item volta ao valor original no carrinho
 * aberto do caixa. Roda no serviço de contas (service role), conferindo que
 * quem pediu é proprietário/gerente/fiscal da empresa. A atualização do
 * carrinho dispara o aviso em tempo real para a tela do operador.
 */
export async function revertDiscountOperation({
  data,
  context,
}: {
  data: ReturnType<typeof revertDiscountInput>;
  context: BridgeContext;
}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: roles } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId)
    .eq("company_id", data.companyId);
  const supervisor = (roles ?? []).some((r) =>
    ["proprietario", "gerente_geral", "fiscal"].includes(r.role),
  );
  if (!supervisor) throw new Error("Sem permissão para anular desconto");

  const { data: request } = await supabaseAdmin
    .from("pdv_requests")
    .select("*")
    .eq("id", data.requestId)
    .eq("company_id", data.companyId)
    .maybeSingle();
  if (!request) throw new Error("Solicitação não encontrada");
  if (!["adjustment", "discount"].includes(request.action) || !["aprovada", "utilizada"].includes(request.status))
    throw new Error("Só desconto aprovado pode ser anulado");

  const { data: cart } = await supabaseAdmin
    .from("pdv_carts")
    .select("*")
    .eq("session_id", request.session_id)
    .eq("company_id", data.companyId)
    .maybeSingle();
  if (!cart || cart.sale_token !== request.sale_token)
    throw new Error("Esta operação não está mais aberta no caixa");

  const payload = (request.payload ?? {}) as Record<string, unknown>;
  const snapshot = (payload["item_snapshot"] ?? {}) as Record<string, unknown>;
  const itemId = String(snapshot["id"] ?? payload["item_id"] ?? "");
  const items = (Array.isArray(cart.items) ? cart.items : []) as Record<string, unknown>[];
  let changed = false;
  const target = Math.round((data.discount ?? 0) * 100) / 100;
  const nextItems = items.map((item) => {
    if (itemId && String(item["id"]) === itemId && Number(item["discount"] ?? 0) !== target) {
      changed = true;
      return { ...item, discount: target };
    }
    return item;
  });
  const nextCartDiscount = itemId ? Number(cart.discount ?? 0) : target;
  if (!itemId && Number(cart.discount ?? 0) !== target) changed = true;
  if (!changed)
    throw new Error(
      target === 0
        ? "Este desconto já não está aplicado no caixa"
        : "Este já é o desconto aplicado no caixa",
    );

  const { error } = await supabaseAdmin
    .from("pdv_carts")
    .update({
      items: nextItems as never,
      discount: nextCartDiscount,
      revision: Number(cart.revision ?? 0) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("session_id", request.session_id)
    .eq("revision", cart.revision);
  if (error) throw new Error(error.message);

  // Anular (zero): a solicitação volta a constar como recusada, some o botão
  // de anular no admin e o operador é avisado. Outro valor: segue aprovada,
  // com a justificativa registrada.
  await supabaseAdmin
    .from("pdv_requests")
    .update({
      status: target === 0 ? "recusada" : "aprovada",
      decided_by: context.userId,
      decided_at: new Date().toISOString(),
      decision_note:
        data.note?.trim() ||
        (target === 0
          ? "Desconto anulado pelo administrador — desconto não concedido."
          : `Desconto alterado pelo administrador para R$ ${target.toFixed(2).replace(".", ",")}.`),
    })
    .eq("id", request.id);

  await supabaseAdmin.from("audit_log").insert({
    company_id: data.companyId,
    user_id: context.userId,
    action: "revert_discount",
    entity: "pdv_requests",
    entity_id: request.id,
    details: { session_id: request.session_id, item_id: itemId || null, discount: target, note: data.note ?? null },
  });
  return { ok: true };
}
