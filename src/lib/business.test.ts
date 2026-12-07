import { describe, it, expect } from "vitest";
import { adjustmentValue, canAuthorize, resolveBusiness } from "./business";
import type { Tables } from "@/integrations/supabase/types";
const segment = (
  family: string,
  features: Record<string, boolean>,
  labels: Record<string, string>,
) =>
  ({
    id: family,
    category: "Teste",
    name: family,
    family,
    features,
    labels,
  }) as Tables<"business_segments">;
describe("Perfil comercial configurável", () => {
  it("mantém produtos e código de barras no mercadinho", () => {
    const b = resolveBusiness();
    expect(b.features.products).toBe(true);
    expect(b.features.barcode).toBe(true);
    expect(b.features.services).toBe(false);
  });
  it("clínica mostra serviços e paciente, sem leitor de barras", () => {
    const b = resolveBusiness(
      segment(
        "Clínica",
        { products: false, services: true, barcode: false, appointments: true },
        { customer: "Paciente / cliente", finish: "Finalizar atendimento" },
      ),
    );
    expect(b.features.services).toBe(true);
    expect(b.features.barcode).toBe(false);
    expect(b.labels.customer).toBe("Paciente / cliente");
  });
  it("mecânica combina peças, serviços e veículos", () => {
    const b = resolveBusiness(
      segment(
        "Mecânica",
        { products: true, services: true, vehicles: true, work_orders: true },
        { catalog: "Peças e mão de obra" },
      ),
    );
    expect(b.features.vehicles).toBe(true);
    expect(b.features.services).toBe(true);
    expect(b.labels.catalog).toBe("Peças e mão de obra");
  });
  it("permite recursos extras e nomes personalizados por empresa", () => {
    const b = resolveBusiness(undefined, {
      company_id: "a",
      segment_id: "personalizado",
      custom_name: "Meu negócio",
      feature_overrides: { services: true, barcode: false },
      label_overrides: { finish: "Concluir serviço" },
      updated_at: "",
    });
    expect(b.segment).toBe("Meu negócio");
    expect(b.features.services).toBe(true);
    expect(b.features.barcode).toBe(false);
    expect(b.labels.finish).toBe("Concluir serviço");
  });
});
describe("Ajuste de desconto na linha ou atendimento", () => {
  it("percentual de 10% sobre 100 resulta em 90", () =>
    expect(adjustmentValue(100, "percent", 10)).toBe(90));
  it("desconto fixo de 15 sobre 100 resulta em 85", () =>
    expect(adjustmentValue(100, "fixed", 15)).toBe(85));
  it.each(["price", "promotion", "manual", "other"])(
    "valor final no tipo %s é explicitamente autorizado",
    (type) => expect(adjustmentValue(100, type, 80)).toBe(80),
  );
  it("não aceita desconto superior ao valor original", () =>
    expect(() => adjustmentValue(100, "fixed", 101)).toThrow());
  it("não aceita percentuais acima de 100", () =>
    expect(() => adjustmentValue(100, "percent", 101)).toThrow());
  it("não aceita valores negativos ou inválidos", () => {
    expect(() => adjustmentValue(100, "manual", -1)).toThrow();
    expect(() => adjustmentValue(100, "percent", NaN)).toThrow();
  });
});
describe("Permissões de autorização", () => {
  it("operador nunca autoriza solicitações", () =>
    expect(canAuthorize(["operador_caixa"], [], "adjustment")).toBe(false));
  it("fiscal pode ajustar desconto, mas não cancelar venda por padrão", () => {
    expect(canAuthorize(["fiscal"], [], "adjustment")).toBe(true);
    expect(canAuthorize(["fiscal"], [], "cancel_sale")).toBe(false);
  });
  it("permissão desativada pelo administrador prevalece", () =>
    expect(
      canAuthorize(
        ["gerente_geral"],
        [{ company_id: "a", role: "gerente_geral", action: "price", allowed: false }],
        "price",
      ),
    ).toBe(false));
  it("administrador mantém acesso total", () =>
    expect(canAuthorize(["proprietario"], [], "cancel_sale")).toBe(true));
});
