import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { calculateCredit } from "./credit";
describe("Fiado com vencimento", () => {
 it("não cobra antes do vencimento nem dentro da tolerância", () => {
  expect(calculateCredit(100, "2026-12-10", 1, 2, 3, "2026-12-09").total).toBe(100);
  expect(calculateCredit(100, "2026-12-10", 1, 2, 3, "2026-12-13").total).toBe(100);
 });
 it("cobra juros simples somente nos dias além da tolerância", () => {
  expect(calculateCredit(100, "2026-12-10", 1, 0, 3, "2026-12-15")).toEqual({ principal: 100, days: 2, interest: 2, late_fee: 0, total: 102 });
 });
 it("soma uma única multa e juros simples, sem juros compostos", () => {
  expect(calculateCredit(100, "2026-12-10", 1, 2, 0, "2026-12-20")).toEqual({ principal: 100, days: 10, interest: 10, late_fee: 2, total: 112 });
 });
});
