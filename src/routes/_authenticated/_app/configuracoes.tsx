import { BusinessProfileEditor } from "@/components/pdv/BusinessProfileEditor";
import { CreditSettings } from "@/components/pdv/CreditSettings";
import { businessQuery } from "@/lib/business-queries";
import { companyQuery } from "@/hooks/use-company";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { maskCnpj, maskPhone } from "@/lib/input-masks";
import { parseCompanyInfo, type CompanyInfo } from "@/lib/company-info";
import { errMsg } from "@/lib/format";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/_app/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — MutPDV" },
      { name: "description", content: "Dados da empresa." },
      { property: "og:title", content: "Configurações — MutPDV" },
      { property: "og:description", content: "Dados da empresa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async ({ context }) => {
    const c = await context.queryClient.ensureQueryData(companyQuery);
    if (c.company_id) await context.queryClient.ensureQueryData(businessQuery(c.company_id));
  },
  errorComponent: () => <p>Não foi possível carregar as configurações. Reabra esta página.</p>,
  notFoundComponent: () => <p>Configurações não encontradas.</p>,
  component: Config,
});

function Config() {
  const ctx = useCompany();
  const qc = useQueryClient();
  const company = useQuery({
    queryKey: ["company", ctx.company_id],
    queryFn: async () =>
      (await supabase.from("companies").select("*").eq("id", ctx.company_id).single()).data,
  });
  const profile = useQuery({
    queryKey: ["company-profile", ctx.company_id],
    queryFn: async () =>
      (
        await supabase
          .from("company_business_profiles")
          .select("feature_overrides")
          .eq("company_id", ctx.company_id)
          .maybeSingle()
      ).data,
  });
  const [f, setF] = useState({ name: "", cnpj: "" });
  const [info, setInfo] = useState<CompanyInfo>({});
  useEffect(() => {
    if (company.data) setF({ name: company.data.name, cnpj: company.data.cnpj ?? "" });
  }, [company.data]);
  useEffect(() => {
    if (profile.data) setInfo(parseCompanyInfo(profile.data.feature_overrides));
  }, [profile.data]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase
      .from("companies")
      .update({ name: f.name.trim(), cnpj: f.cnpj.trim() || null })
      .eq("id", ctx.company_id);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    const overrides =
      profile.data?.feature_overrides && typeof profile.data.feature_overrides === "object"
        ? (profile.data.feature_overrides as Record<string, unknown>)
        : {};
    const { error: profileError } = await supabase
      .from("company_business_profiles")
      .update({ feature_overrides: { ...overrides, company_info: info } as never })
      .eq("company_id", ctx.company_id);
    if (profileError) {
      toast.error(errMsg(profileError));
      return;
    }
    toast.success("Dados atualizados");
    qc.invalidateQueries();
  }
  return (
    <>
      <PageHeader title="Configurações" description="Cadastro da empresa" />
      <div className="mb-6">
        <BusinessProfileEditor
          company={ctx.company_id}
          owner={ctx.roles.includes("proprietario")}
        />
      </div>
      <Panel className="max-w-xl">
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Razão social / nome</Label>
            <Input
              required
              minLength={2}
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>CNPJ</Label>
            <Input
              inputMode="numeric"
              value={maskCnpj(f.cnpj)}
              onChange={(e) => setF({ ...f, cnpj: maskCnpj(e.target.value) })}
            />
          </div>
          <p className="pt-2 text-sm font-semibold">Dados que saem no cupom</p>
          {(
            [
              ["tradeName", "Nome fantasia"],
              ["address", "Endereço (rua/avenida)"],
              ["number", "Número"],
              ["district", "Bairro"],
              ["city", "Cidade"],
              ["state", "UF"],
              ["zip", "CEP"],
              ["phone", "Telefone / WhatsApp"],
              ["email", "E-mail"],
              ["stateRegistration", "Inscrição estadual (IE)"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="space-y-1.5">
              <Label>{label}</Label>
              <Input
                value={info[key] ?? ""}
                onChange={(e) =>
                  setInfo((prev) => ({
                    ...prev,
                    [key]: key === "phone" ? maskPhone(e.target.value) : e.target.value,
                  }))
                }
              />
            </div>
          ))}
          <Button type="submit">Salvar</Button>
        </form>
        <p className="mt-6 text-xs text-muted-foreground">
          Backups: o banco de dados é copiado automaticamente pela plataforma. Integrações fiscais
          (NF-e/NFC-e), TEF e Pix serão configuradas na Etapa 4.
        </p>
      </Panel>
      {ctx.roles.includes("proprietario") && <CreditSettings company={ctx.company_id}/>}
    </>
  );
}
