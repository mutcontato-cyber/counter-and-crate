import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { companyQuery, useCompany } from "@/hooks/use-company";
import { PROVIDERS, MODALITY_LABELS, STATUS_LABELS, type PayModality, type ProviderId } from "@/lib/payment-providers";
import { brl, dt, errMsg } from "@/lib/format";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { TablePagination, usePagination } from "@/components/app/TablePagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
const TABS = [["instituicoes", "Instituições"], ["taxas", "Taxas"], ["transacoes", "Transações"], ["liquidacoes", "Liquidações"]] as const;
const centerQuery = (company: string) => queryOptions({ queryKey: ["payment-center", company], queryFn: async () => {
  const [a, f, t, s, e, x] = await Promise.all([
    supabase.from("payment_accounts").select("*").eq("company_id", company).order("created_at"),
    supabase.from("payment_fees").select("*").eq("company_id", company),
    supabase.from("payment_transactions").select("*").eq("company_id", company).order("created_at", { ascending: false }).limit(200),
    supabase.from("payment_settlements").select("*").eq("company_id", company).order("expected_date", { ascending: false }).limit(200),
    supabase.from("employees").select("user_id,name,active").eq("company_id", company),
    supabase.from("payment_operator_access").select("*").eq("company_id", company),
  ]);
  for (const r of [a, f, t, s, e, x]) if (r.error) throw r.error;
  return { accounts: a.data ?? [], fees: f.data ?? [], transactions: t.data ?? [], settlements: s.data ?? [], employees: e.data ?? [], access: x.data ?? [] };
} });
export const Route = createFileRoute("/_authenticated/_app/pagamentos")({
  validateSearch: s => ({ tab: typeof s["tab"] === "string" ? s["tab"] : "instituicoes" }),
  beforeLoad: async ({ context }) => { const c = await context.queryClient.ensureQueryData(companyQuery); if (!c.roles?.some(r => ["proprietario", "gerente_geral", "fiscal", "financeiro", "contador"].includes(r))) throw redirect({ to: "/painel" }); return { payCompany: c.company_id! }; },
  loader: async ({ context }) => { await context.queryClient.ensureQueryData(centerQuery(context.payCompany)); },
  head: () => ({ meta: [{ title: "Central de Pagamentos — MutPDV" }, { name: "description", content: "Instituições, taxas, transações e liquidações da empresa." }, { property: "og:title", content: "Central de Pagamentos — MutPDV" }, { property: "og:description", content: "Recebimentos multiprovedor por empresa." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  errorComponent: () => <p className="p-6">Não foi possível carregar a Central de Pagamentos. Atualize a página.</p>,
  notFoundComponent: () => <p>Central não encontrada.</p>,
  component: Center,
});
function Center() {
  const ctx = useCompany(); const owner = ctx.roles.includes("proprietario"); const { tab } = Route.useSearch();
  const { data } = useSuspenseQuery(centerQuery(ctx.company_id)); const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["payment-center", ctx.company_id] });
  const [editing, setEditing] = useState<string | null>(null);
  const transactionsPagination = usePagination(data.transactions, 25);
  const settlementsPagination = usePagination(data.settlements, 25);
  return <>
    <PageHeader title="Central de Pagamentos" description="Cada empresa configura suas próprias instituições, taxas e contas de recebimento." />
    <div role="note" className="mb-5 rounded-xl border border-warning bg-warning/10 p-4 text-sm">As integrações com as instituições estão em preparação. Nenhuma instituição aparece como conectada e nenhuma cobrança é aprovada sem autenticação real com o provedor. Até lá, o caixa continua com registros manuais conferidos pelo operador.</div>
    <nav aria-label="Áreas da Central de Pagamentos" className="mb-6 flex flex-wrap gap-2">{TABS.map(([id, label]) => <Button key={id} asChild variant={tab === id ? "default" : "outline"}><Link to="/pagamentos" search={{ tab: id }}>{label}</Link></Button>)}</nav>
    {tab === "instituicoes" && <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.accounts.map(a => { const p = PROVIDERS.find(x => x.id === a.provider)!; return <Panel key={a.id}>
          <div className="flex items-start gap-3"><span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-sidebar font-bold text-sidebar-primary">{p.initials}</span><div className="min-w-0"><h2 className="truncate font-semibold">{a.display_name}</h2><p className="text-xs text-muted-foreground">{p.name} · {a.environment === "teste" ? "Ambiente de testes" : "Produção"}</p></div></div>
          <p className={`mt-4 inline-block rounded-full px-3 py-1 text-xs ${a.status === "conectado" ? "bg-success/15 text-success" : "bg-muted"}`}>{STATUS_LABELS[a.status]}</p>
          <p className="mt-3 text-sm">Modalidades desejadas: {a.methods.length ? a.methods.map(m => MODALITY_LABELS[m as PayModality]).join(", ") : "nenhuma"}</p>
          <p className="mt-1 text-sm text-muted-foreground">Conta vinculada: {a.receiving_account || a.account_label || "não informada"}</p>
          <div className="mt-4 flex flex-wrap gap-2">{owner && (a.provider === "cielo" ? <Button asChild variant="outline"><Link to="/pagamentos/cielo">Configurar</Link></Button> : <Button variant="outline" onClick={() => setEditing(a.id)}>Configurar</Button>)}<Button variant="outline" onClick={() => toast.info(`A integração oficial com ${p.name} ainda não está disponível. Nenhum teste foi feito e nada foi enviado.`)}>Testar conexão</Button></div>
        </Panel>; })}
        {!data.accounts.length && <Panel className="md:col-span-2 xl:col-span-3"><p className="text-muted-foreground">Nenhuma instituição cadastrada.{owner ? " Adicione abaixo as instituições com as quais sua empresa já trabalha." : ""}</p></Panel>}
      </div>
      {owner && !data.accounts.some(a => a.provider === "cielo") && <Panel className="mb-4 mt-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Usa maquininha Cielo?</h2><p className="text-sm text-muted-foreground">Conecte sua conta e suas maquininhas em três passos.</p></div><Button asChild><Link to="/pagamentos/cielo">Conectar Cielo</Link></Button></Panel>}
      {owner && <AccountForm key={editing ?? "new"} company={ctx.company_id} account={data.accounts.find(a => a.id === editing)} employees={data.employees} access={data.access} onDone={() => { setEditing(null); refresh(); }} />}
    </>}
    {tab === "taxas" && <Fees company={ctx.company_id} owner={owner} accounts={data.accounts} fees={data.fees} onSaved={refresh} />}
    {tab === "transacoes" && <Panel><h2 className="mb-3 font-semibold">Transações processadas por instituições</h2>{data.transactions.length ? <><table className="w-full text-sm"><thead><tr className="text-left"><th>Data</th><th>Instituição</th><th>Modalidade</th><th>Bruto</th><th>Taxas</th><th>Líquido</th><th>Status</th></tr></thead><tbody>{transactionsPagination.pageItems.map(t => <tr key={t.id} className="border-t"><td>{dt(t.created_at)}</td><td>{data.accounts.find(a => a.id === t.account_id)?.display_name}</td><td>{MODALITY_LABELS[t.method as PayModality] ?? t.method}</td><td>{brl(t.amount)}</td><td>{t.fee_amount == null ? "—" : brl(t.fee_amount)}</td><td>{t.net_amount == null ? "—" : brl(t.net_amount)}</td><td>{t.status}</td></tr>)}</tbody></table><div className="mt-4"><TablePagination page={transactionsPagination.page} pageSize={transactionsPagination.pageSize} pageCount={transactionsPagination.pageCount} total={transactionsPagination.total} onPage={transactionsPagination.setPage} onPageSize={transactionsPagination.setPageSize} itemLabel="transações" /></div></> : <p className="text-muted-foreground">Nenhuma transação confirmada por instituição ainda. Pagamentos registrados manualmente continuam no Histórico do Frente de Caixa.</p>}</Panel>}
    {tab === "liquidacoes" && <Panel><h2 className="mb-1 font-semibold">Contas de recebimento e liquidação</h2><p className="mb-4 text-sm text-muted-foreground">A liquidação é feita pela instituição contratada diretamente na conta do comerciante. O MutPDV não guarda nem transfere valores; apenas mostra o que a instituição informar.</p>{data.settlements.length ? <><table className="w-full text-sm"><thead><tr className="text-left"><th>Prevista</th><th>Efetiva</th><th>Bruto</th><th>Taxas</th><th>Líquido</th><th>Destino</th><th>Status</th></tr></thead><tbody>{settlementsPagination.pageItems.map(s => <tr key={s.id} className="border-t"><td>{s.expected_date ?? "—"}</td><td>{s.settled_date ?? "—"}</td><td>{brl(s.gross_amount)}</td><td>{brl(s.fee_amount)}</td><td>{brl(s.net_amount)}</td><td>{s.destination ?? "—"}</td><td>{s.status}</td></tr>)}</tbody></table><div className="mt-4"><TablePagination page={settlementsPagination.page} pageSize={settlementsPagination.pageSize} pageCount={settlementsPagination.pageCount} total={settlementsPagination.total} onPage={settlementsPagination.setPage} onPageSize={settlementsPagination.setPageSize} itemLabel="liquidações" /></div></> : <p className="text-muted-foreground">Nenhuma liquidação informada por instituição.</p>}</Panel>}
  </>;
}
type Account = { id: string; provider: string; display_name: string; account_label: string | null; environment: string; methods: string[]; receiving_account: string | null; status: string };
function AccountForm({ company, account, employees, access, onDone }: { company: string; account?: Account | undefined; employees: { user_id: string; name: string; active: boolean }[]; access: { account_id: string; user_id: string }[]; onDone: () => void }) {
  const [f, setF] = useState({ provider: account?.provider ?? "mercadopago", display_name: account?.display_name ?? "", account_label: account?.account_label ?? "", environment: account?.environment ?? "teste", receiving_account: account?.receiving_account ?? "" });
  const [methods, setMethods] = useState<string[]>(account?.methods ?? []);
  const [allowed, setAllowed] = useState<string[]>(account ? access.filter(a => a.account_id === account.id).map(a => a.user_id) : []);
  const save = useMutation({ mutationFn: async () => {
    const row = { ...f, provider: f.provider as ProviderId, company_id: company, methods, account_label: f.account_label || null, receiving_account: f.receiving_account || null };
    const r = account ? await supabase.from("payment_accounts").update(row).eq("id", account.id).select("id").single() : await supabase.from("payment_accounts").insert(row).select("id").single();
    if (r.error) throw r.error;
    const id = r.data.id;
    const del = await supabase.from("payment_operator_access").delete().eq("account_id", id); if (del.error) throw del.error;
    if (allowed.length) { const ins = await supabase.from("payment_operator_access").insert(allowed.map(user_id => ({ account_id: id, company_id: company, user_id }))); if (ins.error) throw ins.error; }
  }, onSuccess: () => { toast.success("Configuração salva. A instituição segue aguardando conexão real."); onDone(); }, onError: e => toast.error(errMsg(e)) });
  const disconnect = useMutation({ mutationFn: async () => { const r = await supabase.from("payment_accounts").update({ status: "desconectado", active: false, is_default: false, verified_at: null }).eq("id", account!.id); if (r.error) throw r.error; }, onSuccess: () => { toast.success("Instituição desconectada"); onDone(); }, onError: e => toast.error(errMsg(e)) });
  return <Panel className="mt-6 max-w-3xl"><h2 className="font-semibold">{account ? "Configurar instituição" : "Adicionar instituição"}</h2>
    <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
      <div><Label htmlFor="pay-provider">Instituição</Label><select id="pay-provider" disabled={!!account} value={f.provider} onChange={e => setF({ ...f, provider: e.target.value })} className="h-10 w-full rounded-md border bg-background px-3">{PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      <div><Label htmlFor="pay-name">Nome da integração</Label><Input id="pay-name" required minLength={2} maxLength={80} value={f.display_name} onChange={e => setF({ ...f, display_name: e.target.value })} /></div>
      <div><Label htmlFor="pay-account">Identificação da conta</Label><Input id="pay-account" maxLength={120} value={f.account_label} onChange={e => setF({ ...f, account_label: e.target.value })} /></div>
      <div><Label htmlFor="pay-env">Ambiente de operação</Label><select id="pay-env" value={f.environment} onChange={e => setF({ ...f, environment: e.target.value })} className="h-10 w-full rounded-md border bg-background px-3"><option value="teste">Ambiente de testes</option><option value="producao">Ambiente de produção</option></select></div>
      <div className="sm:col-span-2"><Label htmlFor="pay-receiving">Conta de recebimento (como aparece na instituição)</Label><Input id="pay-receiving" maxLength={160} value={f.receiving_account} onChange={e => setF({ ...f, receiving_account: e.target.value })} /></div>
      <fieldset className="sm:col-span-2"><legend className="text-sm font-medium">Modalidades que deseja usar</legend><div className="mt-2 flex flex-wrap gap-3">{(Object.keys(MODALITY_LABELS) as PayModality[]).map(m => <label key={m} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={methods.includes(m)} onChange={e => setMethods(e.target.checked ? [...methods, m] : methods.filter(x => x !== m))} />{MODALITY_LABELS[m]}</label>)}</div><p className="mt-1 text-xs text-muted-foreground">Somente as modalidades que a instituição realmente oferecer serão liberadas no caixa após a conexão.</p></fieldset>
      <fieldset className="sm:col-span-2"><legend className="text-sm font-medium">Operadores que podem usar (nenhum marcado = todos)</legend><div className="mt-2 flex flex-wrap gap-3">{employees.filter(e => e.active).map(e => <label key={e.user_id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allowed.includes(e.user_id)} onChange={ev => setAllowed(ev.target.checked ? [...allowed, e.user_id] : allowed.filter(x => x !== e.user_id))} />{e.name}</label>)}</div></fieldset>
      <div className="rounded-lg bg-muted p-3 text-sm sm:col-span-2"><b>Credenciais (Access Token, chaves de API):</b> não digite aqui. Elas serão pedidas em um formulário protegido, guardadas somente no servidor, quando a integração oficial desta instituição for ativada.</div>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button disabled={save.isPending}>Salvar configurações</Button><Button type="button" variant="outline" disabled title="Disponível quando a integração oficial estiver ativa">Conectar instituição</Button>{account && account.status !== "desconectado" && <Button type="button" variant="outline" onClick={() => disconnect.mutate()}>Desconectar</Button>}{account && <Button type="button" variant="ghost" onClick={onDone}>Voltar</Button>}</div>
    </form></Panel>;
}
function Fees({ company, owner, accounts, fees, onSaved }: { company: string; owner: boolean; accounts: { id: string; display_name: string }[]; fees: { id: string; account_id: string; method: string; installments: number; percent: number; fixed_amount: number; settlement_days: number; anticipation_percent: number | null }[]; onSaved: () => void }) {
  const [f, setF] = useState({ account_id: accounts[0]?.id ?? "", method: "pix", installments: "1", percent: "", fixed_amount: "0", settlement_days: "0", anticipation_percent: "" });
  const save = useMutation({ mutationFn: async () => { const r = await supabase.from("payment_fees").upsert({ company_id: company, account_id: f.account_id, method: f.method, installments: Number(f.installments), percent: Number(f.percent), fixed_amount: Number(f.fixed_amount), settlement_days: Number(f.settlement_days), anticipation_percent: f.anticipation_percent === "" ? null : Number(f.anticipation_percent), source: "manual", updated_at: new Date().toISOString() }, { onConflict: "account_id,method,installments" }); if (r.error) throw r.error; }, onSuccess: () => { toast.success("Taxa cadastrada"); onSaved(); }, onError: e => toast.error(errMsg(e)) });
  const sorted = [...fees].sort((a, b) => a.method.localeCompare(b.method) || a.installments - b.installments || a.percent - b.percent);
  const pagination = usePagination(sorted, 25);
  return <div className="space-y-5"><Panel><h2 className="mb-1 font-semibold">Comparativo de taxas cadastradas</h2><p className="mb-4 text-sm text-muted-foreground">Taxas informadas manualmente pela empresa, conforme o contrato com cada instituição. Não são taxas oficiais. Para cada modalidade, a menor taxa aparece primeiro.</p>{sorted.length ? <><table className="w-full text-sm"><thead><tr className="text-left"><th>Instituição</th><th>Modalidade</th><th>Parcelas</th><th>Taxa</th><th>Fixo</th><th>Recebimento</th><th>Antecipação</th></tr></thead><tbody>{pagination.pageItems.map(x => <tr key={x.id} className="border-t"><td>{accounts.find(a => a.id === x.account_id)?.display_name}</td><td>{MODALITY_LABELS[x.method as PayModality]}</td><td>{x.installments}x</td><td>{x.percent.toLocaleString("pt-BR")}%</td><td>{brl(x.fixed_amount)}</td><td>{x.settlement_days} dias</td><td>{x.anticipation_percent == null ? "—" : x.anticipation_percent.toLocaleString("pt-BR") + "%"}</td></tr>)}</tbody></table><div className="mt-4"><TablePagination page={pagination.page} pageSize={pagination.pageSize} pageCount={pagination.pageCount} total={pagination.total} onPage={pagination.setPage} onPageSize={pagination.setPageSize} itemLabel="taxas" /></div></> : <p className="text-muted-foreground">Nenhuma taxa cadastrada.</p>}</Panel>
    {owner && accounts.length > 0 && <Panel><h2 className="mb-3 font-semibold">Cadastrar taxa</h2><form className="grid gap-3 sm:grid-cols-3" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
      <div><Label htmlFor="fee-account">Instituição</Label><select id="fee-account" value={f.account_id} onChange={e => setF({ ...f, account_id: e.target.value })} className="h-10 w-full rounded-md border bg-background px-3">{accounts.map(a => <option key={a.id} value={a.id}>{a.display_name}</option>)}</select></div>
      <div><Label htmlFor="fee-method">Modalidade</Label><select id="fee-method" value={f.method} onChange={e => setF({ ...f, method: e.target.value })} className="h-10 w-full rounded-md border bg-background px-3">{(Object.keys(MODALITY_LABELS) as PayModality[]).map(m => <option key={m} value={m}>{MODALITY_LABELS[m]}</option>)}</select></div>
      <div><Label htmlFor="fee-inst">Parcelas</Label><Input id="fee-inst" type="number" min="1" max="24" value={f.installments} onChange={e => setF({ ...f, installments: e.target.value })} /></div>
      <div><Label htmlFor="fee-percent">Taxa (%)</Label><Input id="fee-percent" type="number" min="0" max="100" step="0.01" required value={f.percent} onChange={e => setF({ ...f, percent: e.target.value })} /></div>
      <div><Label htmlFor="fee-fixed">Valor fixo (R$)</Label><Input id="fee-fixed" type="number" min="0" step="0.01" value={f.fixed_amount} onChange={e => setF({ ...f, fixed_amount: e.target.value })} /></div>
      <div><Label htmlFor="fee-days">Prazo de recebimento (dias)</Label><Input id="fee-days" type="number" min="0" max="365" value={f.settlement_days} onChange={e => setF({ ...f, settlement_days: e.target.value })} /></div>
      <div><Label htmlFor="fee-ant">Custo de antecipação (%)</Label><Input id="fee-ant" type="number" min="0" max="100" step="0.01" value={f.anticipation_percent} onChange={e => setF({ ...f, anticipation_percent: e.target.value })} /></div>
      <div className="self-end"><Button disabled={save.isPending || !f.account_id}>Salvar taxa</Button></div>
    </form></Panel>}</div>;
}
