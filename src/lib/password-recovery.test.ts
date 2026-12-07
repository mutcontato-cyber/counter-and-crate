import { expect, it } from "vitest";
import { validateRecoveryPassword } from "./password-recovery";

it("requires at least eight characters for the new password", () => {
  expect(validateRecoveryPassword("short", "short")).not.toBeNull();
  expect(validateRecoveryPassword("long-enough", "long-enough")).toBeNull();
});
it("requires the confirmation to match", () => {
  expect(validateRecoveryPassword("long-enough", "different-password")).toBe("As senhas não coincidem.");
});