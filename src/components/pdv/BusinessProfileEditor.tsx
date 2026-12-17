import { useEffect, useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { businessQuery } from "@/lib/business-queries";
import {
  AUTH_ACTIONS,
  FEATURES,
  LABELS,
  resolveBusiness,
  type BusinessLabels,
  type Feature,
} from "@/lib/business";
import { errMsg } from "@/lib/format";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export function BusinessProfileEditor({ company, owner }: { company: string; owner: boolean }) {
  const { data } = useSuspenseQuery(businessQuery(company));
  const qc = useQueryClient();
  const [segment, setSegment] = useState(data.profile?.segment_id ?? "mercadinho");
  const [custom, setCustom] = useState(data.profile?.custom_name ?? "");
  const [features, setFeatures] = useState(data.business.features);
  const [labels, setLabels] = useState(data.business.labels);
  const [permissions, setPermissions] = useState(data.permissions);
  useEffect(() => {
    setSegment(data.profile?.segment_id ?? "mercadinho");
    setCustom(data.profile?.custom_name ?? "");
    setFeatures(data.business.features);
    setLabels(data.business.labels);
    setPermissions(data.permissions);
  }, [data]);
  const save = useMutation({
    mutationFn: async () => {
      const p = await supabase
        .from("company_business_profiles")
        .upsert({
          company_id: company,
          segment_id: segment,
          custom_name: custom.trim() || null,
          // Preserva chaves que não são recursos (ex.: expense_shares, o
          // rateio manual de custos fixos por produto).
          feature_overrides: {
            ...(data.profile?.feature_overrides &&
            typeof data.profile.feature_overrides === "object"
              ? (data.profile.feature_overrides as Record<string, unknown>)
              : {}),
            ...features,
          },
          label_overrides: labels,
        });
      if (p.error) throw p.error;
      const rows = (["gerente_geral", "fiscal"] as const).flatMap((role) =>
        Object.keys(AUTH_ACTIONS).map((action) => ({
          company_id: company,
          role,
          action,
          allowed:
            permissions.find((p) => p.role === role && p.action === action)?.allowed ??
            (role === "gerente_geral" || ["discount", "adjustment", "price"].includes(action)),
        })),
      );
      const r = await supabase.from("pdv_role_permissions").upsert(rows);
      if (r.error) throw r.error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["business", company] });
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      toast.success("Perfil comercial e permissões salvos");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <section className="rounded-2xl border bg-card p-6">
      <h2 className="text-xl font-semibold">Perfil comercial da empresa</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Uma empresa, um PDV. A escolha adapta os recursos e os nomes sem apagar seus cadastros.
      </p>
      <form
        className="mt-6 space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <fieldset disabled={!owner || save.isPending} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="business-segment">Tipo de negócio</Label>
              <select
                id="business-segment"
                className="mt-1 h-10 w-full rounded-md border bg-background px-3"
                value={segment}
                onChange={(e) => {
                  setSegment(e.target.value);
                  const b = resolveBusiness(data.segments.find((s) => s.id === e.target.value));
                  setFeatures(b.features);
                  setLabels(b.labels);
                }}
              >
                {[...new Set(data.segments.map((s) => s.category))].map((c) => (
                  <optgroup key={c} label={c}>
                    {data.segments
                      .filter((s) => s.category === c)
                      .map((s) => (
                        <option value={s.id} key={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>
            {segment === "personalizado" && (
              <div>
                <Label htmlFor="business-custom">Nome do segmento</Label>
                <Input
                  id="business-custom"
                  required
                  minLength={2}
                  maxLength={120}
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                />
              </div>
            )}
          </div>
          <div>
            <h3 className="mb-3 font-semibold">Recursos habilitados</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(Object.keys(FEATURES) as Feature[]).map((key) => (
                <label key={key} className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={features[key]}
                    onChange={(e) => setFeatures((f) => ({ ...f, [key]: e.target.checked }))}
                  />
                  {FEATURES[key]}
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Peso usa quantidade decimal; balança conectada não está integrada. Recursos comerciais
              não incluem prontuário clínico.
            </p>
          </div>
          <details>
            <summary className="cursor-pointer font-semibold">
              Personalizar nomes da interface
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {(Object.keys(LABELS) as (keyof BusinessLabels)[]).map((key) => (
                <div key={key}>
                  <Label htmlFor={`business-label-${key}`}>{LABELS[key]}</Label>
                  <Input
                    id={`business-label-${key}`}
                    required
                    maxLength={80}
                    value={labels[key]}
                    onChange={(e) => setLabels((l) => ({ ...l, [key]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
          </details>
          <details>
            <summary className="cursor-pointer font-semibold">
              O que gerente e fiscal podem autorizar
            </summary>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-2">Operação</th>
                    <th className="p-2">Gerente</th>
                    <th className="p-2">Fiscal</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(AUTH_ACTIONS).map(([action, label]) => (
                    <tr key={action} className="border-b">
                      <td className="p-2">{label}</td>
                      {(["gerente_geral", "fiscal"] as const).map((role) => (
                        <td key={role} className="p-2">
                          <input
                            type="checkbox"
                            aria-label={`${role === "fiscal" ? "Fiscal" : "Gerente"}: ${label}`}
                            checked={
                              permissions.find((p) => p.role === role && p.action === action)
                                ?.allowed ??
                              (role === "gerente_geral" ||
                                ["discount", "adjustment", "price"].includes(action))
                            }
                            onChange={(e) =>
                              setPermissions((ps) => [
                                ...ps.filter((p) => p.role !== role || p.action !== action),
                                { company_id: company, role, action, allowed: e.target.checked },
                              ])
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          {owner && (
            <Button type="submit" disabled={save.isPending}>
              Salvar perfil comercial
            </Button>
          )}
        </fieldset>
      </form>
      {!owner && (
        <p className="mt-4 text-sm text-muted-foreground">
          Somente o proprietário altera este perfil.
        </p>
      )}
    </section>
  );
}
