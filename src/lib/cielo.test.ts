import { describe, expect, it } from "vitest";
import { cieloStatusFromHttp } from "./cielo";
describe("cieloStatusFromHttp", () => {
  it("só conecta com resposta real de sucesso", () => expect(cieloStatusFromHttp(200).status).toBe("conectado"));
  it("credenciais recusadas", () => expect(cieloStatusFromHttp(401).status).toBe("credenciais_invalidas"));
  it("falha do provedor não conecta", () => expect(cieloStatusFromHttp(500).status).toBe("erro"));
});

import { cieloOrderResult } from "./cielo";
describe("cieloOrderResult", () => {
  it("confirma só pedido PAID com valor coberto", () => {
    expect(cieloOrderResult({ status: "PAID", payments: [{ amount: 1000 }] }, 1000)).toBe("confirmado");
    expect(cieloOrderResult({ status: "PAID", payments: [{ amount: 500 }] }, 1000)).toBe("aguardando");
    expect(cieloOrderResult({ status: "ENTERED", payments: [] }, 1000)).toBe("aguardando");
    expect(cieloOrderResult({ status: "CANCELED" }, 1000)).toBe("cancelado");
  });
});
