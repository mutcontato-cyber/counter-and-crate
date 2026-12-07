import { describe, expect, it } from "vitest";
import { cieloStatusFromHttp } from "./cielo";
describe("cieloStatusFromHttp", () => {
  it("só conecta com resposta real de sucesso", () => expect(cieloStatusFromHttp(200).status).toBe("conectado"));
  it("credenciais recusadas", () => expect(cieloStatusFromHttp(401).status).toBe("credenciais_invalidas"));
  it("falha do provedor não conecta", () => expect(cieloStatusFromHttp(500).status).toBe("erro"));
});
