import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { can, type AppRole } from "@/lib/roles";
import { companyQuery, useCompany } from "./use-company";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn() } }));

function readContext(data: unknown) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // Untagged key deliberately permits malformed cached API payloads.
  client.setQueryData<unknown>([...companyQuery.queryKey], data);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(() => useCompany(), { wrapper }), client };
}

describe("company context roles", () => {
  it.each([{}, { roles: null }, null])("handles incomplete cached context %j without granting permissions", (data) => {
    const { result, unmount, client } = readContext(data);
    expect(result.current.roles.map((role) => role)).toEqual([]);
    expect(can(result.current.roles, "manage_master")).toBe(false);
    expect(can(result.current.roles, "operate_pos")).toBe(false);
    unmount();
    client.clear();
  });

  it("preserves the returned company and roles", () => {
    const roles: AppRole[] = ["proprietario", "fiscal"];
    const { result, unmount, client } = readContext({ company_id: "company-test", company_name: "Teste", roles });
    expect(result.current.company_id).toBe("company-test");
    expect(result.current.roles).toEqual(roles);
    expect(can(result.current.roles, "manage_master")).toBe(true);
    unmount();
    client.clear();
  });
});