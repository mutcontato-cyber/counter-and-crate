import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { companyQuery, useCompany } from "@/hooks/use-company";
import { connectCielo, cieloCredentialInfo } from "@/lib/cielo.functions";
import { STATUS_LABELS } from "@/lib/payment-providers";
import { errMsg } from "@/lib/format";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const cieloQuery = (company: string) => queryOptions({ queryKey: ["cielo", company], queryFn: async () => {
  const [a, t] = await Promise.all([
    supabase.from("payment_accounts").select("*").eq("company_id", company).eq("provider", "cielo").order("created_at").limit(1),
    supabase.from("payment_terminals").select("*").eq("company_id", company).order("created_at"),
  ]);
  if (a.error) throw a.error; if (t.error) throw t.error;
  return { account: a.data[0] ?? null, terminals: t.data };
} });

export const Route = createFileRoute("/_authenticated/_app/pagamentos_/cielo")({
  beforeLoad: async ({ context }) => { const c = await context.queryClient.ensureQueryData(companyQuery); if (!c.roles?.includes("proprietario")) throw redirect({ to: "/painel" }); return { cieloCompany: c.company_id! }; },
  loader: async ({ context }) => { await context.queryClient.ensureQueryData(cieloQuery(context.cieloCompany)); },
  head: () => ({ meta: [{ title: "Conectar Cielo — MutPDV" }, { name: "description", content: "Conecte sua conta Cielo e suas maquininhas ao caixa." }, { property: "og:title", content: "Conectar Cielo — MutPDV" }, { property: "og:description", content: "Conexão da Cielo em três passos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  errorComponent: () => <p className="p-6">Não foi possível carregar a conexão Cielo. Atualize a página.</p>,
  notFoundComponent: () => <p>Página não encontrada.</p>,
  component: CieloPage,
});

const METHODS = [["debito", "Débito"], ["credito", "Crédito à vista"], ["credito_parcelado", "Crédito parcelado"], ["pix", "PIX na maquininha"]] as const;
function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) {
  return <Panel><div className="mb-4 flex items-center gap-3"><span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${done ? "bg-success text-success-foreground" : "bg-primary text-primary-foreground"}`}>{done ? "✓" : n}</span><h2 className="font-semibold">{title}</h2></div>{children}</Panel>;
}

function CieloPage() {
  const ctx = useCompany(); const company = ctx.company_id; const qc = useQueryClient();
  const { data } = useSuspenseQuery(cieloQuery(company)); const acc = data.account;
  const getInfo = useServerFn(cieloCredentialInfo);
  const info = useQuery({ queryKey: ["cielo-cred", acc?.id], enabled: !!acc, queryFn: () => getInfo({ data: { companyId: company, accountId: acc!.id } }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["cielo", company] }); qc.invalidateQueries({ queryKey: ["payment-center", company] }); qc.invalidateQueries({ queryKey: ["cielo-cred"] }); };
  const connect = useServerFn(connectCielo);
  const [methods, setMethods] = useState<string[]>(acc?.methods.length ? acc.methods : ["debito", "credito"]);
  const save = useMutation({ mutationFn: (f: FormData) => connect({ data: {
    companyId: company, ...(acc ? { accountId: acc.id } : {}), displayName: String(f.get("name")), environment: f.get("env") === "producao" ? "producao" : "teste",
    clientId: String(f.get("clientId")), ...(String(f.get("token") ?? "") ? { accessToken: String(f.get("token")) } : {}), merchantCode: String(f.get("ec")),
    methods: methods as ("debito" | "credito" | "credito_parcelado" | "pix")[] } }),
    onSuccess: r => { r.status === "conectado" ? toast.success("Cielo conectada!") : toast.error(r.detail); refresh(); }, onError: e => toast.error(errMsg(e)) });
  const addTerm = useMutation({ mutationFn: async (f: FormData) => { const r = await supabase.from("payment_terminals").insert({ company_id: company, account_id: acc!.id, serial_number: String(f.get("serial")).trim(), logical_number: String(f.get("logical") ?? "").trim() || null, label: String(f.get("label") ?? "").trim() || null, model: "L400" }); if (r.error) throw r.error; }, onSuccess: () => { toast.success("Maquininha adicionada"); refresh(); }, onError: e => toast.error(errMsg(e)) });
  const toggle = useMutation({ mutationFn: async (t: { id: string; active: boolean }) => { const r = await supabase.from("payment_terminals").update({ active: !t.active }).eq("id", t.id); if (r.error) throw r.error; }, onSuccess: refresh, onError: e => toast.error(errMsg(e)) });
  const remove = useMutation({ mutationFn: async (id: string) => { const r = await supabase.from("payment_terminals").delete().eq("id", id); if (r.error) throw r.error; }, onSuccess: refresh, onError: e => toast.error(errMsg(e)) });
  const connected = acc?.status === "conectado";

  return <div className="mx-auto max-w-3xl space-y-5">
    <Link to="/pagamentos" search={{ tab: "instituicoes" }} className="text-sm text-muted-foreground hover:underline">← Central de Pagamentos</Link>
    <PageHeader title="Conectar Cielo" description="Três passos para receber cartões pela sua maquininha Cielo direto do caixa." />
    {acc && <div role="status" className={`rounded-xl border p-4 text-sm ${connected ? "border-success bg-success/10" : "border-warning bg-warning/10"}`}><b>{STATUS_LABELS[acc.status]}</b>{acc.status_detail ? ` — ${acc.status_detail}` : ""}</div>}

    <Step n={1} title="Pegue seus dados na Cielo" done={!!info.data?.hasToken}>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Acesse o portal de desenvolvedores da Cielo e entre com o login da sua empresa.</li>
        <li>Crie um app de <b>integração remota (Smart/LIO Order Manager)</b> e copie o <b>Client-Id</b> e o <b>Access-Token</b>.</li>
        <li>O <b>código do estabelecimento (EC)</b> aparece no Meu Cielo ou no comprovante da maquininha.</li>
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">Se o portal não liberar a integração, peça ao seu gerente comercial da Cielo.</p>
    </Step>

    <Step n={2} title="Informe e teste a conexão" done={connected}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); if (!methods.length) { toast.error("Escolha ao menos uma forma de pagamento"); return; } save.mutate(new FormData(e.currentTarget)); }}>
        <div className="sm:col-span-2"><Label htmlFor="name">Nome da conexão</Label><Input id="name" name="name" required defaultValue={acc?.display_name ?? "Cielo"} /></div>
        <div><Label htmlFor="clientId">Client-Id</Label><Input id="clientId" name="clientId" required autoComplete="off" defaultValue={info.data?.clientId ?? ""} key={info.data?.clientId ?? "c"} /></div>
        <div><Label htmlFor="token">Access-Token</Label><Input id="token" name="token" type="password" autoComplete="off" required={!info.data?.hasToken} placeholder={info.data?.hasToken ? "Já salvo — deixe em branco para manter" : ""} /></div>
        <div><Label htmlFor="ec">Código do estabelecimento (EC)</Label><Input id="ec" name="ec" required inputMode="numeric" defaultValue={info.data?.merchantCode ?? ""} key={info.data?.merchantCode ?? "e"} /></div>
        <div><Label htmlFor="env">Ambiente</Label><select id="env" name="env" defaultValue={acc?.environment ?? "teste"} className="h-9 w-full rounded-md border bg-background px-3 text-sm"><option value="teste">Testes (sandbox)</option><option value="producao">Produção (vendas reais)</option></select></div>
        <p className="-mt-2 text-xs text-muted-foreground sm:col-span-2"><b>Testes:</b> use as credenciais do portal para experimentar, sem cobrar ninguém. <b>Produção:</b> use as credenciais de produção que a Cielo envia depois de liberar seu app — as de teste não funcionam aqui.</p>
        <fieldset className="sm:col-span-2"><legend className="mb-2 text-sm font-medium">Formas de pagamento</legend><div className="flex flex-wrap gap-2">{METHODS.map(([id, label]) => { const on = methods.includes(id); return <Button key={id} type="button" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => setMethods(m => on ? m.filter(x => x !== id) : [...m, id])}>{label}</Button>; })}</div></fieldset>
        <p className="text-xs text-muted-foreground sm:col-span-2">As credenciais ficam guardadas só no servidor e nunca aparecem de novo na tela.</p>
        <Button className="sm:col-span-2" disabled={save.isPending}>{save.isPending ? "Testando com a Cielo…" : "Salvar e testar conexão"}</Button>
      </form>
    </Step>

    {acc?.environment === "teste" && <Panel>
      <h2 className="mb-1 font-semibold">{connected ? "Teste aprovado! Agora vá para vendas reais" : "Como passar para vendas reais (produção)"}</h2>
      <p className="mb-3 text-sm text-muted-foreground">O ambiente de testes não cobra ninguém. Para receber de verdade, a Cielo precisa liberar seu app e enviar credenciais novas:</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>No portal de desenvolvedores da Cielo, abra o seu app e peça a <b>liberação para produção</b> (homologação), informando o seu <b>EC</b>.</li>
        <li>Se não houver o botão, peça ao seu gerente comercial da Cielo ou ao suporte de desenvolvedores: "liberar o Order Manager (Smart/LIO) em produção para o EC …".</li>
        <li>A Cielo envia um <b>Client-Id</b> e um <b>Access-Token de produção</b> (diferentes dos de teste).</li>
        <li>Volte aqui, troque o ambiente para <b>Produção</b>, cole as credenciais novas no passo 2 e clique em <b>Salvar e testar conexão</b>.</li>
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">A liberação depende da Cielo e pode levar alguns dias. Se a Cielo recusar em produção, quase sempre é porque ainda estão sendo usadas as credenciais de teste.</p>
    </Panel>}

    <Step n={3} title="Cadastre suas maquininhas" done={data.terminals.length > 0}>
      {!acc ? <p className="text-sm text-muted-foreground">Conclua o passo 2 para cadastrar as maquininhas.</p> : <>
        <p className="mb-4 text-sm text-muted-foreground">Digite o número de série que fica na etiqueta atrás da maquininha (ex.: L400). O <b>número lógico</b> (ex.: 1234567-8) aparece no comprovante ou em Configurações da L400 e serve para mandar a cobrança só para essa maquininha; sem ele, a cobrança aparece em todas as maquininhas da loja. A Cielo não envia essa lista automaticamente.</p>
        <form className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; addTerm.mutate(new FormData(f), { onSuccess: () => f.reset() }); }}>
          <div><Label htmlFor="serial">Número de série</Label><Input id="serial" name="serial" required minLength={3} /></div>
          <div><Label htmlFor="logical">Número lógico</Label><Input id="logical" name="logical" placeholder="1234567-8" /></div>
          <div><Label htmlFor="label">Apelido (opcional)</Label><Input id="label" name="label" placeholder="Caixa 1" /></div>
          <Button disabled={addTerm.isPending}>Adicionar</Button>
        </form>
        <ul className="mt-4 divide-y rounded-lg border">{data.terminals.map(t => <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3 sm:flex sm:justify-between">
          <div className="min-w-0"><p className="truncate font-medium">{t.label || t.serial_number}</p><p className="text-xs text-muted-foreground">{t.model} · Série {t.serial_number} · {t.logical_number ? `Lógico ${t.logical_number}` : "Sem número lógico"} · {t.active ? "Ativa" : "Desativada"}</p></div>
          <div className="flex shrink-0 gap-2"><Button size="sm" variant="outline" onClick={() => toggle.mutate(t)}>{t.active ? "Desativar" : "Ativar"}</Button><Button size="sm" variant="ghost" onClick={() => remove.mutate(t.id)}>Remover</Button></div>
        </li>)}{!data.terminals.length && <li className="p-3 text-sm text-muted-foreground">Nenhuma maquininha cadastrada.</li>}</ul>
      </>}
    </Step>
  </div>;
}
