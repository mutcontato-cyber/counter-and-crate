import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQuery as useBusinessQuery } from "@tanstack/react-query";
import { businessQuery } from "@/lib/business-queries";
import { companyQuery } from "@/hooks/use-company";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { maskCnpj } from "@/lib/input-masks";
import { errMsg } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [
      { title: "Cadastro da empresa — MutPDV" },
      { name: "description", content: "Cadastre sua empresa e primeira loja." },
      { property: "og:title", content: "Cadastro da empresa — MutPDV" },
      { property: "og:description", content: "Cadastre sua empresa e primeira loja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Onboarding,
});

function Onboarding() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const ctx = useQuery(companyQuery);
  const [f, setF] = useState({ name: "", cnpj: "", store: "Loja Matriz", owner: "" });
  const [busy, setBusy] = useState(false);
  const [segment, setSegment] = useState("mercadinho");
  const [custom, setCustom] = useState("");
  const segments = useBusinessQuery(businessQuery("00000000-0000-0000-0000-000000000000"));

  if (ctx.data?.company_id && ctx.data.active === false) {
    return (
      <Center>
        <h1 className="text-2xl font-semibold">Acesso inativo</h1>
        <p className="mt-2 text-muted-foreground">Seu acesso foi desativado pelo proprietário.</p>
        <Button className="mt-6" variant="outline" onClick={() => supabase.auth.signOut()}>
          Sair
        </Button>
      </Center>
    );
  }
  if (ctx.data?.company_id) {
    navigate({ to: "/painel", replace: true });
    return null;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data: companyId, error } = await supabase.rpc("create_company", {
      p_name: f.name,
      p_cnpj: f.cnpj,
      p_store_name: f.store,
      p_owner_name: f.owner,
    });
    if (!error && companyId) {
      const profile = await supabase
        .from("company_business_profiles")
        .upsert({ company_id: companyId, segment_id: segment, custom_name: custom || null });
      if (profile.error) {
        toast.error("Empresa criada; selecione o segmento em Configurações.");
      }
    }
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    await qc.invalidateQueries({ queryKey: companyQuery.queryKey });
    toast.success("Empresa cadastrada. Você é o proprietário.");
    navigate({ to: "/painel", replace: true });
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: k === "cnpj" ? maskCnpj(e.target.value) : e.target.value });

  return (
    <Center>
      <h1 className="text-3xl font-semibold">Cadastre sua empresa</h1>
      <p className="mt-2 text-muted-foreground">
        Quem cadastra a empresa se torna o proprietário, com permissão exclusiva para aprovar
        operações sensíveis.
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Se você é funcionário, peça ao proprietário para criar seu acesso.
      </p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <Field label="Seu nome">
          <Input required value={f.owner} onChange={set("owner")} />
        </Field>
        <Field label="Razão social / nome da empresa">
          <Input required minLength={2} value={f.name} onChange={set("name")} />
        </Field>
        <Field label="CNPJ">
          <Input
            inputMode="numeric"
            value={maskCnpj(f.cnpj)}
            onChange={set("cnpj")}
            placeholder="00.000.000/0000-00"
          />
        </Field>
        <Field label="Nome da primeira loja">
          <Input required minLength={2} value={f.store} onChange={set("store")} />
        </Field>
        <div>
          <Label htmlFor="onboarding-segment">Tipo de negócio</Label>
          <select
            id="onboarding-segment"
            className="h-10 w-full rounded-md border bg-background px-3"
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
          >
            {[...new Set((segments.data?.segments ?? []).map((s) => s.category))].map((c) => (
              <optgroup key={c} label={c}>
                {segments.data?.segments
                  .filter((s) => s.category === c)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        {segment === "personalizado" && (
          <div>
            <Label htmlFor="onboarding-custom">Nome do segmento</Label>
            <Input
              id="onboarding-custom"
              required
              minLength={2}
              maxLength={120}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
          </div>
        )}
        <Button type="submit" className="w-full" size="lg" disabled={busy}>
          Cadastrar empresa
        </Button>
      </form>
    </Center>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 shadow-card">{children}</div>
    </div>
  );
}
