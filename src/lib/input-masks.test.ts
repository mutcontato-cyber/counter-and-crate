import { describe, expect, it } from "vitest";
import { maskCnpj, maskCpf, maskDocument, maskPhone } from "./input-masks";

describe("Brazilian input masks", () => {
  it("formats CNPJ and limits digits", () => { expect(maskCnpj("12345678000190123")).toBe("12.345.678/0001-90"); });
  it("formats CPF", () => { expect(maskCpf("12345678901")).toBe("123.456.789-01"); });
  it("supports CPF and CNPJ documents", () => { expect(maskDocument("12345678901")).toBe("123.456.789-01"); expect(maskDocument("12345678000190")).toBe("12.345.678/0001-90"); });
  it("formats mobile numbers", () => { expect(maskPhone("11987654321")).toBe("(11) 98765-4321"); });
  it("formats landline numbers", () => { expect(maskPhone("1134567890")).toBe("(11) 3456-7890"); });
  it("handles pasted masks, deletions and empty values", () => { expect(maskCnpj("12.345.678/0001-90")).toBe("12.345.678/0001-90"); expect(maskPhone("(11) 98765-4321")).toBe("(11) 98765-4321"); expect(maskCpf("123.")).toBe("123"); expect(maskPhone("")).toBe(""); });
});
