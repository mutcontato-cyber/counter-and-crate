import { describe, expect, it } from "vitest";
import { displayLogin, toLoginEmail } from "./login-id";
describe("login por telefone", () => {
  it("telefone com máscara vira o mesmo login", () => {
    expect(toLoginEmail("(11) 99999-8888")).toBe("11999998888@tel.mutpdv.app");
    expect(toLoginEmail("11999998888")).toBe(toLoginEmail("(11) 99999-8888"));
  });
  it("e-mail continua funcionando", () => expect(toLoginEmail(" Ana@X.com ")).toBe("ana@x.com"));
  it("mostra o telefone", () => expect(displayLogin("11999998888@tel.mutpdv.app")).toBe("11999998888"));
});
