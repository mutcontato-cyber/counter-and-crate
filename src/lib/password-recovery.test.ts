import { expect, it } from "vitest";
import { recoveryLink, validateRecoveryPassword } from "./password-recovery";

it("requires at least eight characters for the new password", () => {
  expect(validateRecoveryPassword("short", "short")).not.toBeNull();
  expect(validateRecoveryPassword("long-enough", "long-enough")).toBeNull();
});
it("requires the confirmation to match", () => {
  expect(validateRecoveryPassword("long-enough", "different-password")).toBe("As senhas não coincidem.");
});it("points the recovery email link at our own site, keeping the single-use code", () => {
  const verify = "https://backend.example/auth/v1/verify?redirect_to=https%3A%2F%2Fpreview.example%2Freset-password&token=d4b764b32ce31d3c82675f2f57ee3d9c&type=recovery";
  expect(recoveryLink(verify, "https://mutpdv.com.br")).toBe("https://mutpdv.com.br/reset-password?token_hash=d4b764b32ce31d3c82675f2f57ee3d9c&type=recovery");
});
it("keeps the original link when it carries no usable code", () => {
  expect(recoveryLink("https://backend.example/auth/v1/verify?type=recovery", "https://mutpdv.com.br")).toBe("https://backend.example/auth/v1/verify?type=recovery");
  expect(recoveryLink("not a url", "https://mutpdv.com.br")).toBe("not a url");
});
