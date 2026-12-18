import { getRouteApi, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { commercialQuery } from "@/lib/business-queries";
import { RECORD_KINDS, type Business, type RecordKind } from "@/lib/business";
import { dt, errMsg } from "@/lib/format";
import { PUBLIC_SITE_URL } from "@/lib/site";
import { maskCpf, maskPhone } from "@/lib/input-masks";
import { lookupCep, maskCep } from "@/lib/cep";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CustomerHistory } from "./CustomerHistory";
const route = getRouteApi("/_authenticated/pdv");
const selectClass = "mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm";
const fields: Record<RecordKind, [string, string][]> = {
  customer: [
    ["phone", "Telefone / WhatsApp"],
    ["email", "E-mail"],
    ["document", "CPF (opcional)"],
    ["birthdate", "Data de nascimento (opcional)"],
    ["zip", "CEP (opcional — preenche o endereço)"],
    ["address", "Endereço (opcional)"],
    ["number", "Número (opcional)"],
    ["district", "Bairro (opcional)"],
    ["city", "Cidade (opcional)"],
    ["state", "UF (opcional)"],
  ],
  professional: [["specialty", "Especialidade / função"]],
  vehicle: [
    ["plate", "Placa"],
    ["model", "Modelo"],
    ["mileage", "Quilometragem"],
  ],
  pet: [
    ["species", "Espécie"],
    ["breed", "Raça"],
  ],
  appointment: [["procedure", "Procedimento / serviço"]],
  work_order: [
    ["vehicle", "Veículo / equipamento"],
    ["service", "Serviços executados"],
    ["materials", "Materiais / peças"],
    ["labor", "Mão de obra"],
    ["travel", "Deslocamento"],
    ["estimate", "Valor do orçamento (R$)"],
  ],
};
export function CommercialModules({
  company,
  business,
  readOnly: readOnlyProp,
  supervisor = false,
}: {
  company: string;
  business: Business;
  readOnly: boolean;
  supervisor?: boolean;
}) {
  const { data } = useSuspenseQuery(commercialQuery(company));
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const qc = useQueryClient();
  const kinds = (Object.keys(RECORD_KINDS) as RecordKind[]).filter(
    (k) => business.features[RECORD_KINDS[k].feature],
  );
  const kind = kinds.find((k) => k === search.resource) ?? kinds[0];
  // Cliente só o administrador cadastra (fiado exige cadastro completo).
  const readOnly = readOnlyProp || (kind === "customer" && !supervisor);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [inviteLink,setInviteLink]=useState("");
  const [historyId,setHistoryId]=useState<string|null>(null);
  const [query,setQuery]=useState("");
  const invite=useMutation({mutationFn:async(id:string)=>{const r=await supabase.rpc("credit_invite",{p_customer:id});if(r.error)throw r.error;return r.data;},onSuccess:token=>{setInviteLink(PUBLIC_SITE_URL+"/acesso-cliente?convite="+encodeURIComponent(token));toast.success("Convite criado. Compartilhe somente com este cliente");},onError:e=>toast.error(errMsg(e))});
  const save = useMutation({
    mutationFn: async () => {
      if (!kind) throw new Error("Recurso desativado");
      if (kind === "customer") {
        // Fiado exige clientes: liga o recurso no perfil antes de gravar,
        // senão o banco recusa o cadastro.
        const { data: profile } = await supabase
          .from("company_business_profiles")
          .select("feature_overrides")
          .eq("company_id", company)
          .maybeSingle();
        const overrides =
          profile?.feature_overrides && typeof profile.feature_overrides === "object"
            ? (profile.feature_overrides as Record<string, unknown>)
            : {};
        if (overrides["customers"] !== true) {
          await supabase
            .from("company_business_profiles")
            .update({ feature_overrides: { ...overrides, customers: true } as never })
            .eq("company_id", company);
        }
      }
      const details = Object.fromEntries([
        ...fields[kind].map(([k]) => [k, form[k] ?? ""]),
        ["notes", form["notes"] ?? ""],
      ]);
      const row = {
        company_id: company,
        kind,
        name: form["name"]?.trim() ?? "",
        customer_id: form["customer_id"] || null,
        professional_id: form["professional_id"] || null,
        starts_at: form["starts_at"] ? new Date(form["starts_at"]).toISOString() : null,
        ends_at: form["ends_at"] ? new Date(form["ends_at"]).toISOString() : null,
        status: form["status"] ?? (kind === "appointment" ? "agendado" : "ativo"),
        details,
      };
      const r =
        editing && editing !== "new"
          ? await supabase
              .from("commercial_records")
              .update(row)
              .eq("id", editing)
              .eq("company_id", company)
          : await supabase.from("commercial_records").insert(row);
      if (r.error) throw r.error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["commercial", company] });
      setEditing(null);
      toast.success("Cadastro comercial salvo");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  function edit(row?: Tables<"commercial_records">) {
    setEditing(row?.id ?? "new");
    const details = row?.details as Record<string, string> | undefined;
    setForm({
      ...details,
      name: row?.name ?? "",
      customer_id: row?.customer_id ?? "",
      professional_id: row?.professional_id ?? "",
      status: row?.status ?? (kind === "appointment" ? "agendado" : "ativo"),
      starts_at: row?.starts_at ? localDate(row.starts_at) : "",
      ends_at: row?.ends_at ? localDate(row.ends_at) : "",
    });
  }
  const input = (key: string, label: string, type = key === "birthdate" ? "date" : "text") => (
    <div key={key}>
      <Label htmlFor={`record-${key}`}>{label}</Label>
      <Input
        id={`record-${key}`}
        type={type}
        value={form[key] ?? ""}
        placeholder={key === "zip" ? "00000-000" : undefined}
        onChange={async (e) => {
          const value =
            key === "document"
              ? maskCpf(e.target.value)
              : key === "phone"
                ? maskPhone(e.target.value)
                : key === "zip"
                  ? maskCep(e.target.value)
                  : e.target.value;
          setForm((f) => ({ ...f, [key]: value }));
          if (key === "zip" && value.replace(/\D/g, "").length === 8) {
            const found = await lookupCep(value);
            if (found) {
              setForm((f) => ({
                ...f,
                zip: found.zip,
                address: found.address || f["address"] || "",
                district: found.district || f["district"] || "",
                city: found.city || f["city"] || "",
                state: found.state || f["state"] || "",
              }));
              toast.success("Endereço preenchido pelo CEP");
            }
          }
        }}
      />
    </div>
  );
  if (!kind)
    return (
      <p>Nenhum recurso comercial habilitado. O proprietário pode habilitá-los em Configurações.</p>
    );
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Cadastros e agenda</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {business.segment} · informações comerciais da sua empresa
          </p>
        </div>
        <div className="flex gap-2">
          <Input
            placeholder="Buscar por nome, telefone ou e-mail"
            className="w-64"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {!readOnly && <Button onClick={() => edit()}>Novo cadastro</Button>}
        </div>
      </div>
      <nav aria-label="Cadastros comerciais" className="mb-5 flex flex-wrap gap-2">
        {kinds.map((k) => (
          <Button
            key={k}
            variant={kind === k ? "default" : "outline"}
            onClick={() => {
              setEditing(null);
              navigate({ search: (p) => ({ ...p, resource: k }) });
            }}
          >
            {RECORD_KINDS[k].label}
          </Button>
        ))}
      </nav>
      {editing && !readOnly && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="mb-6 rounded-2xl border bg-card p-5"
        >
          <h3 className="mb-4 font-semibold">
            {editing === "new" ? "Novo cadastro" : "Editar cadastro"} · {RECORD_KINDS[kind].label}
          </h3>
          <fieldset disabled={save.isPending} className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="record-name">Nome / identificação</Label>
              <Input
                id="record-name"
                required
                minLength={2}
                maxLength={160}
                value={form["name"] ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            {fields[kind].map(([key, label]) => input(key, label))}
            {["vehicle", "pet", "appointment", "work_order"].includes(kind) && (
              <div>
                <Label htmlFor="record-customer">Cliente vinculado</Label>
                <select
                  id="record-customer"
                  className={selectClass}
                  value={form["customer_id"] ?? ""}
                  onChange={(e) => setForm((f) => ({ ...f, customer_id: e.target.value }))}
                >
                  <option value="">Sem vínculo</option>
                  {data
                    .filter((r) => r.kind === "customer" && r.status !== "cancelado")
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
            )}
            {["appointment", "work_order"].includes(kind) && (
              <div>
                <Label htmlFor="record-professional">Profissional responsável</Label>
                <select
                  id="record-professional"
                  required={kind === "appointment"}
                  className={selectClass}
                  value={form["professional_id"] ?? ""}
                  onChange={(e) => setForm((f) => ({ ...f, professional_id: e.target.value }))}
                >
                  <option value="">Selecione</option>
                  {data
                    .filter((r) => r.kind === "professional" && r.status !== "cancelado")
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
            )}
            {kind === "appointment" && (
              <>
                {input("starts_at", "Início", "datetime-local")}
                {input("ends_at", "Fim", "datetime-local")}
              </>
            )}
            <div>
              <Label htmlFor="record-status">Status do cadastro</Label>
              <select
                id="record-status"
                className={selectClass}
                value={form["status"] ?? "ativo"}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              >
                {["ativo", "agendado", "em_andamento", "concluido", "cancelado"].map((s) => (
                  <option value={s} key={s}>
                    {s.replace("_", " ")}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="record-notes">Observações comerciais</Label>
              <Textarea
                id="record-notes"
                maxLength={2000}
                value={form["notes"] ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit">Salvar cadastro</Button>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Cancelar
              </Button>
            </div>
          </fieldset>
        </form>
      )}
      {kind === "customer" && historyId && (() => {
        const row = data.find((r) => r.id === historyId);
        return row ? (
          <CustomerHistory
            company={company}
            customer={{ id: row.id, name: row.name, created_at: row.created_at, details: row.details as Record<string, unknown> }}
            onClose={() => setHistoryId(null)}
          />
        ) : null;
      })()}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {inviteLink&&<div className="rounded-xl border bg-card p-4 md:col-span-2 xl:col-span-3"><Label htmlFor="customer-invitation">Convite privado do cliente · válido por 7 dias</Label><Input id="customer-invitation" readOnly value={inviteLink}/><p className="mt-2 text-xs text-muted-foreground">Somente o e-mail cadastrado para este cliente pode aceitar. Compartilhe por um canal privado; gerar outro convite invalida o anterior.</p><Button type="button" variant="outline" className="mt-2" onClick={()=>setInviteLink("")}>Ocultar convite</Button></div>}
        {data
          .filter((r) => r.kind === kind)
          .filter((r) => {
            if (!query.trim()) return true;
            const d = (r.details ?? {}) as Record<string, unknown>;
            return `${r.name} ${d["phone"] ?? ""} ${d["email"] ?? ""}`
              .toLowerCase()
              .includes(query.trim().toLowerCase());
          })
          .sort((a, b) => (a.starts_at ?? a.name).localeCompare(b.starts_at ?? b.name))
          .map((r) => (
            <article key={r.id} className="rounded-2xl border bg-card p-5 shadow-card transition hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold">
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
                    {r.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
                  </span>
                  {r.name}
                </h3>
                <span className="rounded bg-muted px-2 py-1 text-xs">
                  {r.status.replace("_", " ")}
                </span>
              </div>
              {kind==="customer"&&<div className="mt-3 flex flex-wrap gap-2"><Button variant="default" size="sm" asChild><Link to="/clientes/$id" params={{ id: r.id }}>Histórico do cliente</Link></Button>{!readOnly&&<Button variant="outline" size="sm" disabled={invite.isPending} onClick={()=>invite.mutate(r.id)}>Gerar acesso do cliente</Button>}</div>}
              {r.customer_id && (
                <p className="mt-2 text-sm">
                  Cliente: {data.find((c) => c.id === r.customer_id)?.name}
                </p>
              )}
              {r.professional_id && (
                <p className="mt-1 text-sm">
                  Profissional: {data.find((c) => c.id === r.professional_id)?.name}
                </p>
              )}
              {r.starts_at && (
                <p className="mt-2 text-sm">
                  {dt(r.starts_at)} — {dt(r.ends_at)}
                </p>
              )}
              {fields[kind].map(([key, label]) => {
                const value = (r.details as Record<string, unknown>)[key];
                return value ? (
                  <p key={key} className="mt-1 break-words text-sm text-muted-foreground">
                    {label}: {String(value)}
                  </p>
                ) : null;
              })}
              {!readOnly && (
                <Button className="mt-4" variant="outline" size="sm" onClick={() => edit(r)}>
                  Editar cadastro
                </Button>
              )}
            </article>
          ))}
      </div>
      {!data.some((r) => r.kind === kind) && (
        <p className="rounded-xl border bg-card p-10 text-center text-muted-foreground">
          Nenhum cadastro nesta categoria.
        </p>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Agenda impede conflito de horários do mesmo profissional. Cadastros de saúde são comerciais:
        não registre prontuários aqui.
      </p>
    </section>
  );
}
function localDate(date: string) {
  const d = new Date(date);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function CommercialContext({
  context,
  records,
  business,
  disabled,
  onSave,
}: {
  context: Record<string, unknown>;
  records: Tables<"commercial_records">[];
  business: Business;
  disabled: boolean;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  return (
    <ContextForm
      key={JSON.stringify(context)}
      context={context}
      records={records}
      business={business}
      disabled={disabled}
      onSave={onSave}
    />
  );
}
function ContextForm({
  context,
  records,
  business,
  disabled,
  onSave,
}: {
  context: Record<string, unknown>;
  records: Tables<"commercial_records">[];
  business: Business;
  disabled: boolean;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  const [f, setF] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(context).map(([k, v]) => [k, String(v ?? "")])),
  );
  const choices = (Object.keys(RECORD_KINDS) as RecordKind[]).filter(
    (k) => business.features[RECORD_KINDS[k].feature],
  );
  if (!choices.length && !business.features.materials) return null;
  return (
    <details className="mb-4 rounded-xl border bg-card p-4" open={business.features.customers}>
      <summary className="cursor-pointer text-sm font-semibold">Dados do atendimento</summary>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(f);
        }}
      >
        <fieldset disabled={disabled} className="grid gap-3 sm:grid-cols-2">
          {choices.map((kind) => {
            const key = `${kind}_id`;
            return (
              <div key={kind}>
                <Label htmlFor={`context-${kind}`}>
                  {kind === "customer" ? business.labels.customer : RECORD_KINDS[kind].label}
                </Label>
                <select
                  id={`context-${kind}`}
                  className={selectClass}
                  value={f[key] ?? ""}
                  onChange={(e) =>
                    setF((p) =>
                      kind === "customer"
                        ? {
                            customer_id: e.target.value,
                            notes: p["notes"] ?? "",
                            measurement: p["measurement"] ?? "",
                          }
                        : { ...p, [key]: e.target.value },
                    )
                  }
                >
                  <option value="">Não informado</option>
                  {records
                    .filter(
                      (r) =>
                        r.kind === kind &&
                        r.status !== "cancelado" &&
                        (!r.customer_id || r.customer_id === f["customer_id"]),
                    )
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
            );
          })}
          {business.features.materials && (
            <div>
              <Label htmlFor="context-measurement">Metragem / medida do serviço</Label>
              <Input
                id="context-measurement"
                maxLength={120}
                value={f["measurement"] ?? ""}
                onChange={(e) => setF((p) => ({ ...p, measurement: e.target.value }))}
              />
            </div>
          )}
          <div>
            <Label htmlFor="context-notes">Serviços / observações do atendimento</Label>
            <Input
              id="context-notes"
              maxLength={2000}
              value={f["notes"] ?? ""}
              onChange={(e) => setF((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>
          <Button type="submit" variant="outline" className="self-end">
            Salvar dados do atendimento
          </Button>
        </fieldset>
      </form>
      <p className="mt-3 text-xs text-muted-foreground">
        Os vínculos salvos ficam no comprovante. Cadastre pessoas e recursos em Cadastros e agenda.
      </p>
    </details>
  );
}
