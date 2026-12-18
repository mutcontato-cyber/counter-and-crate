import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { brl, dt, errMsg } from "@/lib/format";
import { maskCpf, maskPhone } from "@/lib/input-masks";
import { lookupCep, maskCep } from "@/lib/cep";
import { createCustomerAccount, listParkedSales } from "@/lib/customer-standby.functions";
import { PUBLIC_SITE_URL } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RegisterBadge } from "./RegisterBadge";

type Created = { name: string; phone: string; email: string; password: string };

/**
 * Vendas em standby aguardando cadastro de cliente (fiado) + cadastro
 * completo pelo administrador, com acesso por telefone e senha aleatória
 * para enviar ao cliente pelo WhatsApp.
 */
export function StandbyCustomers({
  company,
  registerName,
  operatorName,
}: {
  company: string;
  registerName: (sessionId: string) => string;
  operatorName: (id: string) => string;
}) {
  const qc = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    document: "",
    address: "",
    district: "",
    city: "",
    state: "",
    zip: "",
    notes: "",
    birthdate: "",
  });
  const standby = useQuery({
    queryKey: ["parked-sales", company, "admin"],
    queryFn: () => listParkedSales({ data: { companyId: company } }),
    refetchInterval: 10000,
  });
  const waiting = (standby.data?.parked ?? []).filter((p) => p.needsCustomer);
  const create = useMutation({
    mutationFn: (standbyId?: string) =>
      createCustomerAccount({
        data: {
          companyId: company,
          name: form.name,
          email: form.email,
          phone: form.phone,
          document: form.document || undefined,
          address: form.address || undefined,
          district: form.district || undefined,
          city: form.city || undefined,
          state: form.state || undefined,
          zip: form.zip || undefined,
          notes: form.notes || undefined,
          birthdate: form.birthdate || undefined,
          standbyId,
        },
      }),
    onSuccess: (result) => {
      setCreated(result);
      setOpenId(null);
      qc.invalidateQueries({ queryKey: ["parked-sales", company] });
      qc.invalidateQueries({ queryKey: ["commercial", company] });
      qc.invalidateQueries({ queryKey: ["pdv", company] });
      toast.success("Cliente cadastrado e acesso criado. O operador já pode retomar a venda");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const field = (key: keyof typeof form, label: string, required = false) => (
    <div key={key}>
      <Label htmlFor={`customer-${key}`}>
        {label}
        {required ? " *" : ""}
      </Label>
      <Input
        id={`customer-${key}`}
        required={required}
        type={key === "email" ? "email" : "text"}
        value={form[key]}
        placeholder={key === "zip" ? "00000-000" : undefined}
        onChange={async (e) => {
          const value =
            key === "phone"
              ? maskPhone(e.target.value)
              : key === "document"
                ? maskCpf(e.target.value)
                : key === "zip"
                  ? maskCep(e.target.value)
                  : e.target.value;
          setForm((f) => ({ ...f, [key]: value }));
          if (key === "zip" && value.replace(/\D/g, "").length === 8) {
            const found = await lookupCep(value);
            if (found)
              setForm((f) => ({
                ...f,
                zip: found.zip,
                address: found.address || f.address,
                district: found.district || f.district,
                city: found.city || f.city,
                state: found.state || f.state,
              }));
          }
        }}
      />
    </div>
  );
  const whatsappLink = created
    ? `https://wa.me/55${created.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
        `Olá, ${created.name}! Seu cadastro foi criado. Para acompanhar suas compras e seu fiado, acesse ${PUBLIC_SITE_URL}/acesso-cliente e entre com seu telefone ${maskPhone(created.phone)} e a senha ${created.password}. Guarde essa senha e não compartilhe.`,
      )}`
    : "";
  return (
    <section className="mb-6">
      {created && (
        <div className="mb-4 rounded-2xl border border-success/50 bg-success/10 p-5">
          <p className="font-semibold">Acesso criado para {created.name}</p>
          <p className="mt-1 text-sm">
            Login pelo telefone <strong>{maskPhone(created.phone)}</strong> · senha{" "}
            <strong>{created.password}</strong> · e-mail {created.email}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild>
              <a href={whatsappLink} target="_blank" rel="noreferrer">
                <MessageCircle className="size-4" /> Enviar acesso pelo WhatsApp
              </a>
            </Button>
            <Button variant="outline" onClick={() => setCreated(null)}>
              Fechar
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            A senha aparece só agora. Se perder, cadastre novamente ou peça para o cliente usar
            “Esqueci minha senha”.
          </p>
        </div>
      )}
      {waiting.length > 0 && (
        <>
          <h3 className="text-lg font-semibold">Vendas em espera aguardando cadastro (fiado)</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            O operador deixou a venda em standby. Cadastre o cliente para ele retomar e concluir
            no fiado.
          </p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {waiting.map((p) => (
              <article key={p.id} className="rounded-2xl border border-warning bg-card p-5">
                <p className="flex items-center gap-2 text-sm">
                  <RegisterBadge name={registerName(p.sessionId)} /> {operatorName(p.operatorId)}
                </p>
                <p className="mt-2 font-semibold">
                  {p.customerName || "Cliente sem cadastro"} · {brl(p.total)} · {p.itemsCount}{" "}
                  itens
                </p>
                <p className="text-xs text-muted-foreground">Em espera desde {dt(p.parkedAt)}</p>
                {openId === p.id ? (
                  <form
                    className="mt-4 grid gap-3 sm:grid-cols-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      create.mutate(p.id);
                    }}
                  >
                    {field("name", "Nome completo", true)}
                    {field("phone", "Telefone / WhatsApp", true)}
                    {field("email", "E-mail", true)}
                    {field("document", "CPF")}
                    <div>
                      <Label htmlFor="customer-birthdate">Data de nascimento</Label>
                      <Input
                        id="customer-birthdate"
                        type="date"
                        value={form.birthdate}
                        onChange={(e) => setForm((f) => ({ ...f, birthdate: e.target.value }))}
                      />
                    </div>
                    {field("zip", "CEP (opcional — preenche o endereço)")}
                    {field("address", "Endereço (opcional)")}
                    {field("district", "Bairro (opcional)")}
                    {field("city", "Cidade (opcional)")}
                    {field("state", "UF (opcional)")}
                    {field("notes", "Observações")}
                    <div className="flex gap-2 sm:col-span-2">
                      <Button type="submit" disabled={create.isPending}>
                        Cadastrar cliente e criar acesso
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setOpenId(null)}>
                        Voltar
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button
                    className="mt-3"
                    onClick={() => {
                      setForm((f) => ({ ...f, name: p.customerName || f.name }));
                      setOpenId(p.id);
                    }}
                  >
                    Cadastrar cliente
                  </Button>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
