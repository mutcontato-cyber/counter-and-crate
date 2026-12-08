import { describe, expect, it } from "vitest";
import { toPtBr } from "./error-pt";
describe("alertas em português", () => {
  it("senha fraca", () => expect(toPtBr("Password is known to be weak and easy to guess, please choose a different one.")).toMatch(/muito comum/));
  it("tamanho mínimo", () => expect(toPtBr("Password should be at least 6 characters.")).toBe("A senha precisa ter pelo menos 6 caracteres."));
  it("credenciais", () => expect(toPtBr("Invalid login credentials")).toBe("Login ou senha incorretos."));
  it("mensagem já em português fica igual", () => expect(toPtBr("Loja inválida")).toBe("Loja inválida"));
});
