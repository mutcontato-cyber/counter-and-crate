import { describe, expect, it } from "vitest";
const url = process.env["PDV_TEST_API_URL"];
const key = process.env["PDV_TEST_PUBLIC_KEY"];
const owner = process.env["PDV_TEST_OWNER_TOKEN"];
const operator = process.env["PDV_TEST_OPERATOR_TOKEN"];
const fiscal = process.env["PDV_TEST_FISCAL_TOKEN"];
const session = process.env["PDV_TEST_OPERATOR_SESSION"];
const company = process.env["PDV_TEST_COMPANY"];
const product = process.env["PDV_TEST_PRODUCT"];
const service = process.env["PDV_TEST_SERVICE"];
const store = process.env["PDV_TEST_STORE"];
async function api(
  path: string,
  payload?: Record<string, unknown>,
  token = operator,
  method?: string,
) {
  const r = await fetch(`${url}/rest/v1/${path}`, {
    method: method ?? (payload ? "POST" : "GET"),
    headers: {
      apikey: key ?? "",
      Authorization: `Bearer ${token ?? key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const text = await r.text();
  return { ok: r.ok, data: text ? JSON.parse(text) : null };
}
async function cart() {
  const r = await api(`pdv_carts?session_id=eq.${session}`);
  return r.data[0] as {
    revision: number;
    items: {
      id: string;
      discount: number;
      quantity: number;
      unit_price: number;
      product_id: string;
    }[];
    discount: number;
    commercial_context: Record<string, unknown>;
  };
}
async function command(action: string, payload: Record<string, unknown> = {}, token = operator) {
  const c = await cart();
  return api(
    "rpc/pdv_command",
    { p_session: session, p_action: action, p_revision: c.revision, p_payload: payload },
    token,
  );
}
describe.skipIf(!url || !owner || !operator || !fiscal)(
  "Multissegmento na Lovable Cloud — dados isolados",
  () => {
    it("fiscal não altera configurações gerais nem permissões", async () => {
      const r = await api(
        `companies?id=eq.${company}`,
        { name: "Não pode alterar" },
        fiscal,
        "PATCH",
      );
      expect(r.ok).toBe(true);
      expect(r.data).toEqual([]);
      const p = await api(
        "pdv_role_permissions",
        { company_id: company, role: "fiscal", action: "cancel_sale", allowed: true },
        fiscal,
      );
      expect(p.ok).toBe(false);
    });
    it("fiscal não pode registrar produtos como operador nem cancelar venda por padrão", async () => {
      expect((await command("add", { product_id: product }, fiscal)).ok).toBe(false);
      const r = await api(
        "rpc/pdv_can_authorize",
        { p_company: company, p_action: "cancel_sale" },
        fiscal,
      );
      expect(r.data).toBe(false);
    });
    it("operador não altera o perfil comercial nem decide solicitações", async () => {
      const r = await api(
        `company_business_profiles?company_id=eq.${company}`,
        { segment_id: "clinica" },
        operator,
        "PATCH",
      );
      expect(r.data).toEqual([]);
      const p = await api(
        "rpc/pdv_review",
        { p_request: "00000000-0000-0000-0000-000000000000", p_decision: "approve" },
        operator,
      );
      expect(p.ok).toBe(false);
    });
    it("serviços não geram movimento de estoque na conclusão e cancelamento", async () => {
      expect((await command("clear", { reason: "Reiniciar teste de serviço" }, owner)).ok).toBe(
        true,
      );
      expect((await command("add", { product_id: service })).ok).toBe(true);
      expect(
        (await command("payments", { payments: [{ method: "dinheiro", amount: 100 }] })).ok,
      ).toBe(true);
      const r = await command("finalize");
      expect(r.ok).toBe(true);
      const sale = r.data.sale_id;
      const items = await api(`sale_items?sale_id=eq.${sale}`);
      expect(items.data[0].item_kind).toBe("service");
      const moves = await api(`stock_movements?reference_id=eq.${sale}`, undefined, owner);
      expect(moves.data).toEqual([]);
      expect(
        (
          await api(
            "rpc/pdv_cancel_sale",
            { p_sale: sale, p_reason: "Cancelar serviço isolado de teste" },
            owner,
          )
        ).ok,
      ).toBe(true);
      const after = await api(`stock_movements?reference_id=eq.${sale}`, undefined, owner);
      expect(after.data).toEqual([]);
    });
    it("entrada manual de estoque para serviço é recusada", async () => {
      const r = await api(
        "rpc/register_stock_entry",
        {
          p_store: store,
          p_product: service,
          p_qty: 1,
          p_reason: "Teste de proteção de serviço",
          p_idem: "service-guard-test",
        },
        owner,
      );
      expect(r.ok).toBe(false);
      expect(r.data.message).toContain("Serviço não movimenta estoque");
    });
    it("uma única aprovação concorrente aplica desconto no item correto e não é reutilizável", async () => {
      expect((await command("add", { product_id: service })).ok).toBe(true);
      expect((await command("add", { product_id: product })).ok).toBe(true);
      const c = await cart();
      const target = c.items.find((i) => i.product_id === service);
      expect(target).toBeDefined();
      const req = await command("adjustment", {
        item_id: target!.id,
        adjustment_type: "percent",
        value: 10,
        reason: "Desconto de teste no serviço",
      });
      expect(req.ok).toBe(true);
      const id = req.data.request_id;
      const results = await Promise.all([
        api(
          "rpc/pdv_review",
          { p_request: id, p_decision: "approve", p_note: "Aprovação de teste" },
          fiscal,
        ),
        api(
          "rpc/pdv_review",
          { p_request: id, p_decision: "approve", p_note: "Aprovação concorrente de teste" },
          fiscal,
        ),
      ]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok)[0]?.data.message).toContain("Solicitação já decidida");
      const after = await cart();
      expect(after.items.find((i) => i.product_id === service)?.discount).toBe(10);
      expect(after.items.find((i) => i.product_id === product)?.discount).toBe(0);
      expect(
        (await api("rpc/pdv_review", { p_request: id, p_decision: "approve" }, fiscal)).ok,
      ).toBe(false);
    });
    it("desativar permissão de fiscal bloqueia autorização no servidor", async () => {
      expect(
        (
          await api(
            `pdv_role_permissions?company_id=eq.${company}&role=eq.fiscal&action=eq.price`,
            { allowed: false },
            owner,
            "PATCH",
          )
        ).ok,
      ).toBe(true);
      const c = await cart();
      const r = await command("price", {
        item_id: c.items[0]?.id,
        amount: 75,
        reason: "Solicitação de teste com permissão desativada",
      });
      expect(r.ok).toBe(true);
      const decision = await api(
        "rpc/pdv_review",
        { p_request: r.data.request_id, p_decision: "approve" },
        fiscal,
      );
      expect(decision.ok).toBe(false);
      expect(decision.data.message).toContain("Sem permissão");
      expect((await command("cancel_request")).ok).toBe(true);
    });
    it("cartão de contexto comercial rejeita vínculo de outra empresa", async () => {
      const r = await command("context", { customer_id: process.env["PDV_TEST_FOREIGN_CUSTOMER"] });
      expect(r.ok).toBe(false);
      expect(r.data.message).toContain("Vínculo comercial inválido");
    });
    it("operador e fiscal não leem dados de outra empresa", async () => {
      const other = process.env["PDV_TEST_FOREIGN_COMPANY"];
      expect(
        (await api(`commercial_records?company_id=eq.${other}`, undefined, operator)).data,
      ).toEqual([]);
      expect(
        (await api(`commercial_records?company_id=eq.${other}`, undefined, fiscal)).data,
      ).toEqual([]);
      expect(
        (await api(`company_business_profiles?company_id=eq.${other}`, undefined, fiscal)).data,
      ).toEqual([]);
    });
    it("reduzir preço limita desconto ao valor da linha", async () => {
      const c = await cart();
      const target = c.items.find((i) => i.product_id === service);
      expect(target).toBeDefined();
      expect(
        (
          await command(
            "price",
            { item_id: target!.id, amount: 5, reason: "Reduzir valor para teste de limite" },
            owner,
          )
        ).ok,
      ).toBe(true);
      const after = await cart();
      expect(after.items.find((i) => i.id === target!.id)?.discount).toBe(5);
    });
    it("solicitação de cancelamento de venda finalizada exige autorização e é única", async () => {
      expect((await command("clear", { reason: "Reiniciar cancelamento isolado" }, owner)).ok).toBe(
        true,
      );
      expect((await command("add", { product_id: service })).ok).toBe(true);
      expect(
        (await command("payments", { payments: [{ method: "dinheiro", amount: 100 }] })).ok,
      ).toBe(true);
      const r = await command("finalize");
      expect(r.ok).toBe(true);
      const sale = r.data.sale_id;
      const req = await api("rpc/pdv_request_sale_cancel", {
        p_sale: sale,
        p_reason: "Cancelar venda finalizada no teste",
      });
      expect(req.ok).toBe(true);
      expect(
        (await api("rpc/pdv_review", { p_request: req.data, p_decision: "approve" }, fiscal)).ok,
      ).toBe(false);
      expect(
        (
          await api(
            "rpc/pdv_review",
            {
              p_request: req.data,
              p_decision: "approve",
              p_note: "Cancelamento autorizado no teste",
            },
            owner,
          )
        ).ok,
      ).toBe(true);
      expect((await api(`sales?id=eq.${sale}`)).data[0].status).toBe("cancelada");
      expect(
        (await api("rpc/pdv_review", { p_request: req.data, p_decision: "approve" }, owner)).ok,
      ).toBe(false);
    });
    it("não aceita versão antiga do carrinho", async () => {
      const c = await cart();
      const r = await api(
        "rpc/pdv_command",
        {
          p_session: session,
          p_action: "clear",
          p_revision: c.revision - 1,
          p_payload: { reason: "Revisão antiga isolada" },
        },
        owner,
      );
      expect(r.ok).toBe(false);
      expect(r.data.message).toContain("A operação mudou");
    });
  },
);
