import { describe, it, expect } from "vitest";
const url = process.env["PDV_TEST_API_URL"];
const key = process.env["PDV_TEST_PUBLIC_KEY"];
const operatorToken = process.env["PDV_TEST_OPERATOR_TOKEN"];
const ownerToken = process.env["PDV_TEST_OWNER_TOKEN"];
const session = process.env["PDV_TEST_OPERATOR_SESSION"];
const ownerSession = process.env["PDV_TEST_OWNER_SESSION"];
const company = process.env["PDV_TEST_COMPANY"];
const usedRequest = process.env["PDV_TEST_USED_REQUEST"];
async function rpc(name: string, payload: Record<string, unknown>, token = operatorToken) {
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: key ?? "",
      Authorization: `Bearer ${token ?? key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  return { ok: response.ok, status: response.status, data: await response.json() };
}
async function cart() {
  const response = await fetch(`${url}/rest/v1/pdv_carts?session_id=eq.${session}`, {
    headers: { apikey: key ?? "", Authorization: `Bearer ${operatorToken}` },
  });
  return (await response.json())[0] as { revision: number; discount: number; items: unknown[] };
}
describe.skipIf(!url || !operatorToken || !ownerToken)(
  "PDV — regras na Lovable Cloud (empresa isolada de teste)",
  () => {
    it("não permite chamadas anônimas às operações do caixa", async () => {
      const r = await rpc("pdv_command", { p_session: session, p_action: "sync" }, "");
      expect(r.ok).toBe(false);
    });
    it("não expõe o carrinho de outro operador", async () => {
      const response = await fetch(`${url}/rest/v1/pdv_carts?session_id=eq.${ownerSession}`, {
        headers: { apikey: key ?? "", Authorization: `Bearer ${operatorToken}` },
      });
      expect(response.ok).toBe(true);
      expect(await response.json()).toEqual([]);
    });
    it("não permite operar sessão de outra pessoa", async () => {
      const r = await rpc("pdv_command", { p_session: ownerSession, p_action: "sync" });
      expect(r.ok).toBe(false);
      expect(r.data.message).toContain("Caixa pertence a outro operador");
    });
    it("não permite que operador decida autorizações", async () => {
      const r = await rpc("pdv_decide", { p_request: usedRequest, p_approve: true });
      expect(r.ok).toBe(false);
      expect(r.data.message).toContain("Sem permissão de supervisão");
    });
    it("não permite reutilizar autorização já consumida", async () => {
      const r = await rpc("pdv_decide", { p_request: usedRequest, p_approve: true }, ownerToken);
      expect(r.ok).toBe(false);
      expect(r.data.message).toContain("Solicitação já decidida");
    });
    it("fecha os caminhos antigos que contornariam o carrinho", async () => {
      const r = await rpc("finalize_sale", {
        p_session: session,
        p_items: [],
        p_payments: [],
        p_discount_auth: null,
        p_suspend: false,
        p_idem: "legacy-test",
      });
      expect(r.ok).toBe(false);
      expect(r.data.message).toContain("permission denied");
    });
    it("somente uma aprovação concorrente executa a solicitação", async () => {
      const current = await cart();
      const request = await rpc("pdv_command", {
        p_session: session,
        p_action: "discount",
        p_revision: current.revision,
        p_payload: { amount: 5, reason: "Desconto no teste de concorrência" },
      });
      expect(request.ok).toBe(true);
      expect(request.data.request_id).toBeTruthy();
      const results = await Promise.all([
        rpc("pdv_decide", { p_request: request.data.request_id, p_approve: true }, ownerToken),
        rpc("pdv_decide", { p_request: request.data.request_id, p_approve: true }, ownerToken),
      ]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok)[0]?.data.message).toContain("Solicitação já decidida");
      expect((await cart()).discount).toBe(5);
    });
    it("não aceita operação calculada sobre uma versão antiga do carrinho", async () => {
      const current = await cart();
      const r = await rpc("pdv_command", {
        p_session: session,
        p_action: "clear",
        p_revision: current.revision - 1,
        p_payload: { reason: "Tentativa com revisão antiga" },
      });
      expect(r.ok).toBe(false);
      expect(r.data.message).toContain("A operação mudou");
      expect((await cart()).items).toHaveLength(1);
    });
  },
);
