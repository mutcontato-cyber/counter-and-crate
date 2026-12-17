import { expect, it } from "vitest";
import {
  generateStrongPassword,
  passwordStrength,
  recoveryLink,
  validateRecoveryPassword,
} from "./password-recovery";

it("requires at least eight characters for the new password", () => {
  expect(validateRecoveryPassword("short", "short")).not.toBeNull();
  expect(validateRecoveryPassword("Mercado2026", "Mercado2026")).toBeNull();
});
it("requires the minimum strength level (Média)", () => {
  expect(validateRecoveryPassword("long-enough", "long-enough")).toContain("nível mínimo");
  expect(validateRecoveryPassword("abcdefgh", "abcdefgh")).toContain("nível mínimo");
  expect(passwordStrength("Mercado1").label).toBe("Média");
  expect(passwordStrength("Mercado1").acceptable).toBe(true);
});
it("rates common and repeated passwords as very weak", () => {
  expect(passwordStrength("senha123456").label).toBe("Muito fraca");
  expect(passwordStrength("aaaaaaaaaaaa").acceptable).toBe(false);
});
it("rates a long mixed password as excellent", () => {
  const strength = passwordStrength("Mercado#2026!Caixa");
  expect(strength.label).toBe("Excelente");
  expect(strength.acceptable).toBe(true);
});
it("generates a strong password with every character class", () => {
  const generated = generateStrongPassword();
  expect(generated).toHaveLength(16);
  expect(generated).toMatch(/[a-z]/);
  expect(generated).toMatch(/[A-Z]/);
  expect(generated).toMatch(/\d/);
  expect(generated).toMatch(/[^A-Za-z0-9]/);
  expect(passwordStrength(generated).acceptable).toBe(true);
  expect(generateStrongPassword()).not.toBe(generated);
});
it("requires the confirmation to match", () => {
  expect(validateRecoveryPassword("Mercado2026", "different-password")).toBe("As senhas não coincidem.");
});
it("points the recovery email link at our own site, keeping the single-use code", () => {
  const verify = "https://backend.example/auth/v1/verify?redirect_to=https%3A%2F%2Fpreview.example%2Freset-password&token=d4b764b32ce31d3c82675f2f57ee3d9c&type=recovery";
  expect(recoveryLink(verify, "https://mutpdv.com.br")).toBe("https://mutpdv.com.br/reset-password?token_hash=d4b764b32ce31d3c82675f2f57ee3d9c&type=recovery");
});
it("keeps the original link when it carries no usable code", () => {
  expect(recoveryLink("https://backend.example/auth/v1/verify?type=recovery", "https://mutpdv.com.br")).toBe("https://backend.example/auth/v1/verify?type=recovery");
  expect(recoveryLink("not a url", "https://mutpdv.com.br")).toBe("not a url");
});
