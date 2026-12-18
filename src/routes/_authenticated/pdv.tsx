import { businessQuery, commercialQuery } from "@/lib/business-queries";
import { ACTIVE_REQUEST_STATUSES, canAuthorize } from "@/lib/business";
import { CommercialModules, CommercialContext } from "@/components/pdv/CommercialModules";
import { AdjustmentForm } from "@/components/pdv/AdjustmentForm";
import { NewOperatorForm, NewRegisterButton } from "@/components/pdv/InlineAdd";
import { QuickStoreSetup } from "@/components/pdv/QuickStoreSetup";
import { CieloCharge } from "@/components/pdv/CieloCharge";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useSuspenseQuery, useQueryClient, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CircleDollarSign,
  CreditCard,
  LockKeyhole,
  Monitor,
  Search,
  ShieldCheck,
  ShoppingBasket,
  Wifi,
  WifiOff,
  X,
  Printer,
  LogOut,
  Plus,
  Settings,
  History,
  Banknote,
  QrCode,
  Wallet,
  UtensilsCrossed,
  NotebookText,
  CircleEllipsis,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { companyQuery, useCompany } from "@/hooks/use-company";
import { usePdvLive } from "@/hooks/use-pdv-live";
import { useDesktopScreenTunnel } from "@/lib/screen-share";
import { pdvDataQuery, pdvHistoryQuery } from "@/lib/pdv-queries";
import { productsQuery } from "@/lib/queries";
import { brl, dt, errMsg, qty } from "@/lib/format";
import { PAY_LABELS, type SalePayMethod } from "@/lib/pdv";
import {
  ACTION_LABELS,
  STAGE_LABELS,
  cartTotals,
  paymentSummary,
  validQuantity,
  registerIsOccupied,
  type PdvItem,
  type PdvPayment,
} from "@/lib/pdv-model";
import { BrandLogo } from "@/components/app/BrandLogo";
import { hasPanelAccess } from "@/lib/roles";
import { CartTable } from "@/components/pdv/CartTable";
import { ParkedSalesBar } from "@/components/pdv/ParkedSalesBar";
import { parkSale } from "@/lib/customer-standby.functions";
import { applyFiadoPrices, registerFiadoTerms } from "@/lib/credit-terms.functions";
import { Receipt } from "@/components/pdv/Receipt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { PdvSupervision } from "@/components/pdv/PdvSupervision";
import { PaymentInstitutions } from "@/components/pdv/PaymentInstitutions";

export const Route = createFileRoute("/_authenticated/pdv")({
  validateSearch: (s) => ({
    resource: typeof s["resource"] === "string" ? s["resource"] : "customer",
    page: Math.max(0, Math.floor(Number(s["page"]) || 0)),
    view: typeof s["view"] === "string" ? s["view"] : "venda",
    caixa: typeof s["caixa"] === "string" ? s["caixa"] : "",
    operator: typeof s["operator"] === "string" ? s["operator"] : "",
    action: typeof s["action"] === "string" ? s["action"] : "",
    status: typeof s["status"] === "string" ? s["status"] : "",
    from: typeof s["from"] === "string" ? s["from"] : "",
    to: typeof s["to"] === "string" ? s["to"] : "",
  }),
  beforeLoad: async ({ context }) => {
    const c = await context.queryClient.ensureQueryData(companyQuery);
    if (!c.company_id || !c.active) throw redirect({ to: "/onboarding" });
    if (
      !c.roles?.some((r) =>
        ["proprietario", "gerente_geral", "operador_caixa", "fiscal"].includes(r),
      )
    )
      throw redirect({ to: c.roles?.includes("conferente") ? "/conferencia" : "/painel" });
    return { pdvCompany: c.company_id };
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    if (deps.view === "historico")
      await context.queryClient.ensureQueryData(pdvHistoryQuery(context.pdvCompany, deps));
    await Promise.all([
      context.queryClient.ensureQueryData(pdvDataQuery(context.pdvCompany)),
      context.queryClient.ensureQueryData(productsQuery(context.pdvCompany)),
      context.queryClient.ensureQueryData(businessQuery(context.pdvCompany)),
      context.queryClient.ensureQueryData(commercialQuery(context.pdvCompany)),
    ]);
  },
  errorComponent: ({ error, reset }) => (
    <div className="p-8">
      <h1 className="text-xl">Não foi possível abrir o Frente de Caixa</h1>
      <p className="my-4">{errMsg(error)}</p>
      <Button
        onClick={() => {
          window.location.reload();
          reset();
        }}
      >
        Tentar novamente
      </Button>
      <Link to="/painel" className="ml-4 underline">
        Voltar ao sistema
      </Link>
    </div>
  ),
  notFoundComponent: () => <p className="p-8">Caixa não encontrado.</p>,
  head: () => ({
    meta: [
      { title: "Frente de Caixa — MutPDV" },
      {
        name: "description",
        content: "Atendimento, pagamentos divididos e supervisão dos caixas em tempo real.",
      },
      { property: "og:title", content: "Frente de Caixa — MutPDV" },
      { property: "og:description", content: "Operação de caixa integrada ao MutPDV." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PdvPage,
});
type Operation = { action: string; item?: PdvItem };
function PdvPage() {
  const ctx = useCompany();
  const user = Route.useRouteContext().user;
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const [newOperator, setNewOperator] = useState(false);
  const { data } = useSuspenseQuery(pdvDataQuery(ctx.company_id));
  const { data: products } = useSuspenseQuery(productsQuery(ctx.company_id));
  const { data: businessData } = useSuspenseQuery(businessQuery(ctx.company_id));
  const { data: commercialRecords } = useSuspenseQuery(commercialQuery(ctx.company_id));
  const business = businessData.business;
  const fiscalOnly =
    ctx.roles.includes("fiscal") &&
    !ctx.roles.some((r) => ["proprietario", "gerente_geral", "operador_caixa"].includes(r));
  const allowed = (action: string) =>
    (!fiscalOnly && !ctx.roles.some((r) => r === "proprietario" || r === "gerente_geral")) ||
    canAuthorize(ctx.roles, businessData.permissions, action);
  const supervisor = ctx.roles.some(
    (r) => r === "proprietario" || r === "gerente_geral" || r === "fiscal",
  );
  const owner = ctx.roles.includes("proprietario");
  const connected = usePdvLive(ctx.company_id);
  const ownSession = data.sessions.find((s) => s.operator_id === user.id && s.status === "aberto");
  // Tela ao vivo para o administrador (funcionários cientes em contrato):
  // entrega o token da sessão ao túnel nativo do aplicativo, que fica de
  // prontidão assim que o operador faz login.
  useDesktopScreenTunnel();
  const occupied = (id: string) => registerIsOccupied(data.availability, id);
  const freeRegisters = data.registers.filter((r) => !occupied(r.id));
  const session =
    supervisor && search.caixa ? data.sessions.find((s) => s.id === search.caixa) : ownSession;
  const cart = data.carts.find((c) => c.session_id === session?.id);
  const observing = !!session && session.operator_id !== user.id;
  const pending = data.requests.find(
    (r) => r.session_id === session?.id && ACTIVE_REQUEST_STATUSES.includes(r.status),
  );
  const [dismissedRefusal, setDismissedRefusal] = useState("");
  const refusedDiscount = data.requests.find(
    (r) =>
      r.session_id === session?.id &&
      r.action === "adjustment" &&
      r.status === "recusada" &&
      cart &&
      r.sale_token === cart.sale_token &&
      r.id !== dismissedRefusal,
  );
  const totals = cartTotals(cart?.items ?? [], cart?.discount ?? 0, cart?.surcharge ?? 0);
  const punctualityPercent = Number(
    (businessData.profile?.feature_overrides as Record<string, unknown> | undefined)?.[
      "credit_punctuality_percent"
    ] ?? 0,
  );
  const paySummary = paymentSummary(totals.total, cart?.payments ?? []);
  useEffect(() => {
    if (!ownSession) return;
    const beat = () => {
      supabase.rpc("pdv_heartbeat", { p_session: ownSession.id }).then(({ error }) => {
        if (error) qc.invalidateQueries({ queryKey: ["pdv", ctx.company_id] });
      });
    };
    beat();
    const timer = setInterval(beat, 30000);
    return () => clearInterval(timer);
  }, [ownSession?.id, ctx.company_id, qc]);
  const [clock, setClock] = useState("");
  const [scanner, setScanner] = useState("");
  const scannerRef = useRef<HTMLInputElement>(null);
  const [productSearch, setProductSearch] = useState("");
  const [modal, setModal] = useState("");
  const [op, setOp] = useState<Operation | null>(null);
  const [opItemId, setOpItemId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [nextQty, setNextQty] = useState("1");
  const [register, setRegister] = useState("");
  const [opening, setOpening] = useState("0");
  const [selectedOperator, setSelectedOperator] = useState(user.id);
  const [method, setMethod] = useState<SalePayMethod>("dinheiro");
  const [creditCustomer, setCreditCustomer] = useState("");
  const [standbyName, setStandbyName] = useState("");
  const [creditDue, setCreditDue] = useState(() => {
    const now = new Date();
    const due = new Date(now.getFullYear(), now.getMonth() + 1, 5);
    return due.toISOString().slice(0, 10);
  });
  const [paymentAmount, setPaymentAmount] = useState("");
  const [receiptId, setReceiptId] = useState("");
  const [cfg, setCfg] = useState({
    merge_items: true,
    require_removal_approval: true,
    operator_discount_percent: 0,
    allow_price_change: true,
  });
  const focus = () => scannerRef.current?.focus();
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["pdv", ctx.company_id] });
    qc.invalidateQueries({ queryKey: ["stock"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["pdv-history"] });
  };
  const command = useMutation({
    mutationFn: async ({
      action,
      payload = {},
    }: {
      action: string;
      payload?: Record<string, unknown>;
    }) => {
      if (!session) throw new Error("Abra um caixa para continuar");
      const { data: res, error } = await supabase.rpc("pdv_command", {
        p_session: session.id,
        p_action: action,
        p_payload: payload as never,
        p_revision: cart?.revision ?? 0,
      });
      if (error) throw error;
      return res as Record<string, unknown>;
    },
    onSuccess: async (res, variables) => {
      await refresh();
      if (res["request_id"]) toast.info("Solicitação enviada à supervisão");
      if (res["sale_id"]) {
        if (punctualityPercent > 0 && (cart?.payments ?? []).some((p) => p.method === "fiado")) {
          registerFiadoTerms({
            data: {
              companyId: ctx.company_id,
              saleId: String(res["sale_id"]),
              punctualityPercent,
            },
          }).catch(() => undefined);
        }
        setReceiptId(String(res["sale_id"]));
        setModal("receipt");
        toast.success("Venda finalizada. Caixa pronto para a próxima compra.");
      } else if (variables.action === "close") {
        setModal("");
        toast.success("Caixa fechado");
        await navigate({ search: (prev) => ({ ...prev, caixa: "" }) });
      }
      if (["adjustment", "context", "reply_request"].includes(variables.action)) setModal("");
      if (!res["sale_id"]) focus();
    },
    onError: async (e) => {
      toast.error(errMsg(e));
      await refresh();
    },
  });
  const openMutation = useMutation({
    mutationFn: async () => {
      const existing = data.sessions.find((s) => s.operator_id === selectedOperator && s.status === "aberto");
      if (existing) return { id: existing.id, resumed: true };
      const { data: id, error } = await supabase.rpc("pdv_open", {
        p_register: register,
        p_opening: Number(opening),
        p_operator: selectedOperator,
      });
      if (error) throw error;
      return { id, resumed: false };
    },
    onSuccess: async ({ id, resumed }) => {
      await refresh();
      setModal("");
      await navigate({ search: (prev) => ({ ...prev, view: "venda", caixa: selectedOperator === user.id ? "" : id }) });
      toast.success(resumed ? "Você voltou ao caixa já aberto" : "Caixa disponível para atendimento");
      focus();
    },
    onError: async (e) => { toast.error(errMsg(e)); await refresh(); },
  });
  const settingsMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("pdv_settings")
        .upsert({ ...cfg, company_id: ctx.company_id });
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      setModal("");
      toast.success("Regras do caixa salvas");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const busy = command.isPending || openMutation.isPending;
  const blocked = busy || !!pending;
  useEffect(() => {
    if (!blocked && !modal && !observing && search.view === "venda") focus();
  }, [blocked, modal, observing, search.view, cart?.revision]);
  useEffect(() => {
    const tick = () =>
      setClock(new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "medium" }));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    focus();
  }, [ownSession?.id]);
  useEffect(() => {
    if (session && !cart) command.mutate({ action: "sync" });
  }, [session?.id, cart?.session_id]);
  const seenDecisions = useRef(new Set<string>());
  useEffect(() => {
    data.requests
      .filter((r) => r.requested_by === user.id && !ACTIVE_REQUEST_STATUSES.includes(r.status))
      .forEach((r) => {
        const key = `${r.id}:${r.status}:${r.decided_at ?? ""}`;
        if (seenDecisions.current.has(key)) return;
        seenDecisions.current.add(key);
        if (r.decided_at && Date.now() - new Date(r.decided_at).getTime() < 10000) {
          if (r.status === "utilizada" || r.status === "aprovada")
            toast.success(
              `Solicitação aprovada por ${data.employees.find((e) => e.user_id === r.decided_by)?.name ?? "Supervisão"}: ${r.decision_note ?? "valor aplicado"}`,
            );
          else if (r.status === "recusada")
            toast.error(
              r.action === "adjustment"
                ? `Desconto não concedido: ${r.decision_note ?? "consulte a supervisão"}`
                : `Solicitação recusada: ${r.decision_note ?? "Consulte a supervisão"}`,
              { duration: 10000 },
            );
        }
      });
  }, [data.requests, user.id]);
  const showOperation = (action: string, item?: PdvItem) => {
    setOpItemId("");
    setOp(item ? { action, item } : { action });
    setAmount(
      action === "quantity"
        ? String(item?.quantity ?? 1)
        : action === "price"
          ? String(item?.unit_price ?? 0)
          : "",
    );
    setReason("");
    setModal("operation");
  };
  const startPayment = () => {
    if (!cart?.items.length || blocked || observing) return;
    setModal("payment");
    setPaymentAmount(String(paySummary.missing || totals.total));
    command.mutate({ action: "stage", payload: { stage: "pagamento" } });
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModal("");
        focus();
        return;
      }
      if (modal) return;
      if (["F1", "F2", "F3", "F4", "F5", "F6"].includes(e.key)) e.preventDefault();
      if (e.key === "F1") {
        setProductSearch("");
        setModal("search");
      }
      if (e.key === "F2" && supervisor) navigate({ search: (p) => ({ ...p, view: "historico" }) });
      if (e.key === "F3") {
        scannerRef.current?.focus();
        setModal("quantity");
      }
      if (e.key === "F4" && cart?.items.length && !blocked) showOperation("discount");
      if (e.key === "F5") startPayment();
      if (e.key === "F6")
        if (supervisor) navigate({ search: (p) => ({ ...p, view: "cadastros", resource: "customer" }) });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [modal, cart, blocked, observing, totals.total]);
  const addProduct = (product: (typeof products)[number]) => {
    if (blocked || observing || fiscalOnly) return;
    const quantity = Number(nextQty);
    if (!validQuantity(quantity, product.sold_by_weight)) {
      toast.error("Informe uma quantidade válida para este produto");
      return;
    }
    command.mutate({ action: "add", payload: { product_id: product.id, quantity } });
    setScanner("");
    setNextQty("1");
    setModal("");
  };
  const scan = (e: React.FormEvent) => {
    e.preventDefault();
    const value = scanner.trim();
    const product = products.find(
      (p) => p.active && (p.barcode === value || p.internal_code === value),
    );
    if (product) addProduct(product);
    else {
      setProductSearch(value);
      setModal("search");
    }
  };
  const productMatches = products
    .filter(
      (p) =>
        p.active &&
        business.features[p.item_kind === "service" ? "services" : "products"] &&
        `${p.description} ${p.barcode ?? ""} ${p.internal_code}`
          .toLocaleLowerCase("pt-BR")
          .includes(productSearch.toLocaleLowerCase("pt-BR")),
    )
    .slice(0, 60);
  const operatorName = (id: string) =>
    data.employees.find((e) => e.user_id === id)?.name ??
    (id === user.id ? (ctx.employee?.name ?? "Proprietário") : "Operador");
  const cashSales = data.sales.filter(
    (s) => s.session_id === session?.id && s.status === "finalizada",
  );
  const movements = data.movements.filter((m) => m.session_id === session?.id);
  const cashReceived = cashSales.reduce(
    (n, s) =>
      n +
      s.sale_payments
        .filter((p) => p.method === "dinheiro")
        .reduce((sum, p) => sum + p.amount - p.change_amount, 0),
    0,
  );
  const summary = useQuery({
    queryKey: ["pdv-summary", session?.id, cart?.revision],
    enabled: modal === "close" && !!session,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pdv_session_summary", { p_session: session!.id });
      if (error) throw error;
      return data as {
        payments: Record<string, number>;
        sales_total: number;
        expected: number;
        opening: number;
      };
    },
  });
  const expected = summary.data?.expected ?? 0;
  const receiptQuery = useQuery({
    queryKey: ["pdv-receipt", receiptId],
    enabled: modal === "receipt" && !!receiptId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select("*,sale_items(*),sale_payments(*)")
        .eq("id", receiptId)
        .eq("company_id", ctx.company_id)
        .single();
      if (error) throw error;
      return data;
    },
  });
  const receipt = receiptQuery.data ?? data.sales.find((s) => s.id === receiptId);
  const [reply, setReply] = useState("");
  const seenRequests = useRef(new Set<string>());
  useEffect(() => {
    data.requests
      .filter((r) => ACTIVE_REQUEST_STATUSES.includes(r.status))
      .forEach((r) => {
        if (seenRequests.current.has(r.id)) return;
        seenRequests.current.add(r.id);
        if (supervisor && Date.now() - new Date(r.requested_at).getTime() < 10000)
          toast.info("Nova solicitação de autorização recebida");
      });
  }, [data.requests, supervisor]);
  const view =
    ["venda", "monitoramento", "solicitacoes", "historico", "cadastros"].includes(search.view) &&
    (supervisor || search.view === "venda")
      ? search.view
      : "venda";
  return (
    <div className="min-h-screen bg-muted/40" data-testid="pdv-ready">
      <header className="border-b bg-sidebar text-sidebar-foreground">
        <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-5">
            {hasPanelAccess(ctx.roles) ? (
              <Link to="/painel" aria-label="Voltar ao MutPDV">
                <BrandLogo surface="dark" height={34} />
              </Link>
            ) : (
              <BrandLogo surface="dark" height={34} />
            )}
            <div className="hidden h-8 w-px bg-sidebar-border sm:block" />
            <div>
              <h1 className="text-sm font-semibold">Frente de Caixa · {business.segment}</h1>
              <p className="mt-1 text-xs text-sidebar-foreground/60">{ctx.company_name}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="block font-semibold">
                {session
                  ? data.registers.find((r) => r.id === session.register_id)?.name
                  : "Nenhum caixa aberto"}
              </span>
              <span className="text-sidebar-foreground/60">
                {operatorName(session?.operator_id ?? user.id)}
              </span>
            </div>
            <span
              className={`flex items-center gap-1.5 ${connected ? "text-success" : "text-warning"}`}
            >
              {connected ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}
              {connected ? "Sincronizado" : "Conectando / sem conexão"}
            </span>
            <span className="hidden tabular md:block">{clock || "—"}</span>
            <Button
              variant="ghost"
              size="sm"
              className="text-sidebar-foreground"
              onClick={() => {
                setAmount("");
                setModal("close");
              }}
              disabled={!session || blocked || (!owner && observing)}
            >
              <LogOut /> Fechar caixa
            </Button>
          </div>
        </div>
      </header>
      <div className="border-b bg-card">
        <nav
          aria-label="Áreas do Frente de Caixa"
          className="mx-auto flex max-w-[1920px] items-center gap-1 overflow-x-auto px-4 py-2"
        >
          {hasPanelAccess(ctx.roles) ? (
            <Link
              to="/painel"
              className="mr-3 flex shrink-0 items-center gap-2 px-2 text-xs text-muted-foreground"
            >
              <ArrowLeft className="size-4" /> Sistema
            </Link>
          ) : (
            <button
              type="button"
              onClick={async () => { await supabase.auth.signOut(); window.location.href = "/auth"; }}
              className="mr-3 flex shrink-0 items-center gap-2 px-2 text-xs text-muted-foreground"
            >
              <ArrowLeft className="size-4" /> Sair
            </button>
          )}
          {[
            { id: "venda", label: "Atendimento", icon: ShoppingBasket },
            ...(supervisor
              ? [
                  { id: "monitoramento", label: "Monitoramento", icon: Monitor },
                  {
                    id: "solicitacoes",
                    label: `Solicitações (${data.requests.filter((r) => ACTIVE_REQUEST_STATUSES.includes(r.status)).length})`,
                    icon: ShieldCheck,
                  },
                ]
              : []),
            ...(supervisor ? [{ id: "historico", label: "Histórico", icon: History }] : []),
            ...(supervisor &&
            (business.features.customers ||
              business.features.professionals ||
              business.features.vehicles ||
              business.features.pets ||
              business.features.appointments ||
              business.features.work_orders)
              ? [{ id: "cadastros", label: "Cadastros e agenda", icon: Plus }]
              : []),
          ].map((tab) => (
            <Link
              key={tab.id}
              from="/pdv"
              to="/pdv"
              search={(p) => ({
                ...p,
                view: tab.id,
                caixa: tab.id === "venda" ? (p.caixa ?? "") : "",
              })}
              className={`flex shrink-0 items-center gap-2 rounded-md px-4 py-2 text-sm ${view === tab.id ? "bg-primary/15 font-semibold" : "text-muted-foreground hover:bg-muted"}`}
            >
              <tab.icon className="size-4" />
              {tab.label}
            </Link>
          ))}
          {owner && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => {
                setCfg(
                  data.settings ?? {
                    merge_items: true,
                    require_removal_approval: true,
                    operator_discount_percent: 0,
                    allow_price_change: true,
                  },
                );
                setModal("settings");
              }}
            >
              <Settings /> Regras
            </Button>
          )}
        </nav>
      </div>
      <main className="mx-auto max-w-[1920px] p-4 lg:p-6">
        {view === "cadastros" ? (
          <CommercialModules company={ctx.company_id} business={business} readOnly={fiscalOnly} supervisor={supervisor} />
        ) : view !== "venda" ? (
          <PdvSupervision
            data={data}
            supervisor={supervisor}
            company={ctx.company_id}
            userId={user.id}
            operatorName={operatorName}
            onReceipt={(id) => {
              setReceiptId(id);
              setModal("receipt");
            }}
          />
        ) : (
          <>
            {observing && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning bg-warning/10 p-3 text-sm">
                <span>
                  <ShieldCheck className="mr-2 inline size-4" />
                  Supervisão de {operatorName(session!.operator_id)} · dados reais da operação
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate({ search: (p) => ({ ...p, caixa: "" }) })}
                >
                  Voltar ao meu caixa
                </Button>
              </div>
            )}
            {!session ? (
              <section className="mx-auto mt-10 max-w-2xl rounded-2xl border bg-card p-10 text-center shadow-card">
                <LockKeyhole className="mx-auto mb-5 size-12 text-primary" />
                <h2 className="text-2xl font-semibold">
                  {fiscalOnly
                    ? "Acompanhe os caixas em Monitoramento"
                    : "Abra seu caixa para começar"}
                </h2>
                <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted-foreground">
                  Escolha o caixa e informe o fundo de troco. Seus atendimentos ficam salvos e a
                  supervisão acompanha as operações ao vivo.
                </p>
                <Button
                  className="mt-6"
                  disabled={fiscalOnly || !freeRegisters.length}
                  size="pos"
                  onClick={() => {
                    setRegister(
                      freeRegisters[0]?.id ?? "",
                    );
                    setSelectedOperator(user.id);
                    setModal("open");
                  }}
                >
                  <Plus /> Abrir caixa
                </Button>
                {!data.registers.length &&
                  (ctx.roles.some((r) => r === "proprietario" || r === "gerente_geral") ? (
                    <QuickStoreSetup companyId={ctx.company_id} />
                  ) : (
                    <p className="mt-4 text-sm text-destructive">
                      Peça ao administrador para cadastrar uma loja e um caixa antes de iniciar.
                    </p>
                  ))}
                {data.registers.length > 0 && !freeRegisters.length && !fiscalOnly && (
                  <p className="mt-4 text-sm text-destructive" role="status">
                    Todos os caixas estão ocupados. O administrador precisa cadastrar outro caixa em Lojas ou aguardar um caixa ser fechado.
                  </p>
                )}
                <p className="mt-6 text-xs text-muted-foreground">
                  PIX e cartões: registro manual, sem confirmação bancária.
                </p>
              </section>
            ) : (
              <div className="grid gap-5 min-[900px]:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
                <section className="min-w-0">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold">
                      {business.labels.operation}{" "}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        #{cart?.sale_token.slice(0, 8).toUpperCase()}
                      </span>
                    </h2>
                    <span className="rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
                      {STAGE_LABELS[cart?.stage ?? "aguardando"]}
                    </span>
                  </div>
                  {!observing && !fiscalOnly && (
                    <form
                      onSubmit={scan}
                      className="mb-4 grid grid-cols-[80px_minmax(0,1fr)_auto] gap-2"
                    >
                      <div>
                        <Label htmlFor="scan-qty" className="text-xs">
                          Quantidade
                        </Label>
                        <Input
                          id="scan-qty"
                          type="number"
                          step="0.001"
                          min="0.001"
                          value={nextQty}
                          onChange={(e) => setNextQty(e.target.value)}
                          disabled={blocked}
                        />
                      </div>
                      <div>
                        <Label htmlFor="scanner" className="text-xs">
                          {business.features.barcode
                            ? "Código de barras ou código interno"
                            : business.labels.catalog}
                        </Label>
                        <Input
                          id="scanner"
                          ref={scannerRef}
                          value={scanner}
                          onChange={(e) => setScanner(e.target.value)}
                          placeholder={
                            business.features.barcode
                              ? "Leia o código e pressione Enter"
                              : "Informe um código ou pesquise o serviço"
                          }
                          autoComplete="off"
                          disabled={blocked}
                          className="border-primary/50"
                        />
                      </div>
                      <Button
                        type="button"
                        className="self-end"
                        variant="outline"
                        disabled={blocked}
                        onClick={() => {
                          setProductSearch("");
                          setModal("search");
                        }}
                      >
                        <Search />
                        <span className="hidden sm:inline">Pesquisar · F1</span>
                      </Button>
                      <button type="submit" className="sr-only">
                        Registrar código
                      </button>
                    </form>
                  )}
                  <CommercialContext
                    context={cart?.commercial_context ?? {}}
                    records={commercialRecords}
                    business={business}
                    disabled={blocked || observing || fiscalOnly}
                    onSave={(payload) => command.mutate({ action: "context", payload })}
                  />
                  {refusedDiscount && !observing && (
                    <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-destructive bg-destructive/10 p-4">
                      <div>
                        <p className="text-sm font-semibold text-destructive">
                          Desconto não concedido
                        </p>
                        <p className="mt-1 text-xs">
                          {refusedDiscount.decision_note ??
                            "A supervisão não autorizou o desconto. O produto segue no valor original."}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDismissedRefusal(refusedDiscount.id)}
                      >
                        Entendi
                      </Button>
                    </div>
                  )}
                  {pending && (
                    <div className="mb-4 rounded-xl border border-warning bg-warning/10 p-4">
                      <p className="text-sm font-semibold">
                        Aguardando autorização: {ACTION_LABELS[pending.action] ?? pending.action}
                      </p>
                      <p className="mt-1 text-xs">{pending.reason}</p>
                      {pending.clarification && (
                        <div className="mt-3">
                          <p className="text-sm">Fiscal solicitou: {pending.clarification}</p>
                          {pending.operator_reply && (
                            <p className="text-sm">Sua resposta: {pending.operator_reply}</p>
                          )}
                          {!observing && (
                            <div className="mt-2 flex gap-2">
                              <Input
                                aria-label="Esclarecimento ao fiscal"
                                value={reply}
                                onChange={(e) => setReply(e.target.value)}
                              />
                              <Button
                                disabled={busy || reply.trim().length < 3}
                                onClick={() =>
                                  command.mutate({ action: "reply_request", payload: { reply } })
                                }
                              >
                                Enviar esclarecimento
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                      {!observing && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-2"
                          onClick={() => command.mutate({ action: "cancel_request" })}
                          disabled={busy}
                        >
                          Retirar solicitação
                        </Button>
                      )}
                    </div>
                  )}
                  {session && !observing && (
                    <ParkedSalesBar
                      company={ctx.company_id}
                      sessionId={session.id}
                      hasItems={!!cart?.items.length}
                      disabled={blocked}
                      onRestored={(customerId) => {
                        if (customerId) setCreditCustomer(customerId);
                      }}
                    />
                  )}
                  <CartTable
                    items={cart?.items ?? []}
                    disabled={blocked}
                    catalogLabel={business.labels.catalog}
                    onAction={(action, item) => {
                      if (allowed(action)) showOperation(action, item);
                      else toast.error("Seu perfil não pode executar esta operação");
                    }}
                  />
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      disabled={blocked || !cart?.items.length || !allowed("clear")}
                      onClick={() => showOperation("clear")}
                    >
                      <X /> Cancelar atendimento
                    </Button>
                    <Button
                      variant="outline"
                      disabled={blocked || !cart?.items.length || !allowed("discount")}
                      onClick={() => showOperation("discount")}
                    >
                      Desconto · F4
                    </Button>
                    <Button
                      variant="outline"
                      disabled={blocked || !cart?.items.length || !allowed("adjustment")}
                      onClick={() => setModal("adjustment")}
                    >
                      Solicitar ajuste de desconto
                    </Button>
                    {supervisor && allowed("surcharge") && (
                      <Button
                        variant="outline"
                        disabled={blocked || !cart?.items.length}
                        onClick={() => showOperation("surcharge")}
                      >
                        Acréscimo
                      </Button>
                    )}
                    {!observing && (
                      <>
                        <Button
                          variant="outline"
                          disabled={blocked}
                          onClick={() => showOperation("cash_in")}
                        >
                          Suprimento
                        </Button>
                        <Button
                          variant="outline"
                          disabled={blocked}
                          onClick={() => showOperation("cash_out")}
                        >
                          Sangria
                        </Button>
                      </>
                    )}
                  </div>
                  {supervisor && (
                    <p className="mt-5 text-xs text-muted-foreground">
                      F1 Pesquisa · F2 Histórico · F3 Quantidade · F4 Desconto · F5 Pagamento · ESC
                      Voltar
                    </p>
                  )}
                  {observing && (
                    <div className="mt-5 rounded-xl border bg-card p-4">
                      <h3 className="mb-3 text-sm font-semibold">Últimas ações deste caixa</h3>
                      {data.events
                        .filter((e) => e.session_id === session.id)
                        .slice(0, 8)
                        .map((e) => (
                          <p key={e.id} className="py-1 text-xs text-muted-foreground">
                            {dt(e.created_at)} · {ACTION_LABELS[e.action] ?? e.action} ·{" "}
                            {operatorName(e.user_id)}
                          </p>
                        ))}
                    </div>
                  )}
                </section>
                <aside className="flex flex-col gap-4">
                  <section className="rounded-2xl border bg-card p-5 shadow-card">
                    <div className="flex items-center justify-between border-b pb-4">
                      <h2 className="text-sm font-semibold">Resumo do atendimento</h2>
                      <ShoppingBasket className="size-5 text-muted-foreground" />
                    </div>
                    <dl className="mt-5 space-y-4 text-sm">
                      <div className="flex justify-between">
                        <dt>Itens / unidades</dt>
                        <dd className="tabular">
                          {totals.lines} / {qty(totals.units)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Subtotal</dt>
                        <dd className="tabular">{brl(totals.grossSubtotal)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Descontos</dt>
                        <dd className="tabular text-destructive">− {brl(totals.totalDiscounts)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Acréscimos</dt>
                        <dd className="tabular">{brl(totals.surcharge)}</dd>
                      </div>
                    </dl>
                    <div className="mt-6 rounded-xl bg-sidebar p-5 text-sidebar-foreground">
                      <p className="text-xs font-semibold uppercase tracking-widest text-sidebar-foreground/60">
                        {business.labels.total}
                      </p>
                      <p className="mt-2 text-4xl font-bold tabular" data-testid="cart-total">
                        {brl(totals.total)}
                      </p>
                    </div>
                    <Button
                      size="pos"
                      className="mt-5 w-full"
                      disabled={blocked || !cart?.items.length || observing || fiscalOnly}
                      onClick={startPayment}
                    >
                      <CreditCard /> {business.labels.finish} · F5
                    </Button>
                  </section>
                  {(() => {
                    const decisions = data.requests.filter(
                      (r) =>
                        r.session_id === session?.id &&
                        cart &&
                        r.sale_token === cart.sale_token &&
                        !ACTIVE_REQUEST_STATUSES.includes(r.status),
                    );
                    if (!decisions.length) return null;
                    return (
                      <section className="rounded-xl border bg-card p-4">
                        <p className="text-sm font-semibold">Solicitações desta operação</p>
                        <ul className="mt-3 space-y-2">
                          {decisions.map((r) => {
                            const ok = r.status === "aprovada" || r.status === "utilizada";
                            return (
                              <li
                                key={r.id}
                                className={`rounded-lg border p-3 text-sm ${
                                  ok
                                    ? "border-success/50 bg-success/10"
                                    : "border-destructive/50 bg-destructive/10"
                                }`}
                              >
                                <p className={`font-semibold ${ok ? "text-success" : "text-destructive"}`}>
                                  {ACTION_LABELS[r.action] ?? r.action} —{" "}
                                  {ok ? "aprovada" : r.status}
                                </p>
                                {r.decision_note && (
                                  <p className="mt-1 text-xs text-muted-foreground">{r.decision_note}</p>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    );
                  })()}
                  <section className="rounded-xl border bg-card p-4 text-xs text-muted-foreground">
                    <p className="font-semibold text-foreground">
                      {observing ? "Acompanhamento ao vivo" : "Operação protegida"}
                    </p>
                    <p className="mt-2 leading-5">
                      {observing
                        ? "Produtos, quantidades e pagamentos vêm do caixa do operador."
                        : "Cancelamentos e descontos especiais são enviados ao fiscal, gerente ou proprietário."}
                    </p>
                    <p className="mt-2">Última operação: {dt(cart?.updated_at)}</p>
                    {observing &&
                      cart?.payments.map((p, i) => (
                        <p key={i} className="mt-2">
                          {PAY_LABELS[p.method]} · {brl(p.amount)}
                        </p>
                      ))}
                  </section>
                </aside>
              </div>
            )}
          </>
        )}
      </main>
      <Dialog
        open={!!modal}
        onOpenChange={(o) => {
          if (!o) {
            setModal("");
            focus();
          }
        }}
      >
        <DialogContent
          className={`pdv-dialog ${modal === "search" || modal === "payment" ? "max-w-2xl" : ""} max-h-[90vh] overflow-y-auto`}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {(
                {
                  open: "Abrir caixa",
                  adjustment: "Solicitar ajuste de desconto",
                  search: business.labels.catalog,
                  payment: "Pagamento da compra",
                  operation: ACTION_LABELS[op?.action ?? ""] ?? "Operação",
                  close: "Conferência e fechamento",
                  receipt: "Comprovante da venda",
                  settings: "Regras do Frente de Caixa",
                  quantity: "Quantidade para o próximo produto",
                } as Record<string, string>
              )[modal] ?? "Frente de Caixa"}
            </DialogTitle>
            <DialogDescription>
              {modal === "payment"
                ? "Registre o recebimento somente após conferir o pagamento. PIX e cartões não possuem confirmação automática."
                : "MutPDV · operação de caixa"}
            </DialogDescription>
          </DialogHeader>
          {modal === "adjustment" && cart && (
            <AdjustmentForm
              cart={cart}
              busy={busy}
              onSubmit={(payload) => command.mutate({ action: "adjustment", payload })}
            />
          )}
          {modal === "open" && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                openMutation.mutate();
              }}
            >
              <div>
                <Label htmlFor="open-register">Caixa</Label>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <select
                  id="open-register"
                  required
                  className="mt-1 h-10 w-full min-w-0 rounded-md border bg-background px-3"
                  value={register}
                  onChange={(e) => setRegister(e.target.value)}
                >
                  <option value="">Escolha um caixa</option>
                  {data.registers.map((r) => (
                    <option
                      key={r.id}
                      value={r.id}
                      disabled={occupied(r.id)}
                    >
                      {r.stores?.name} · {r.name}
                      {occupied(r.id)
                        ? " (ocupado)"
                        : ""}
                    </option>
                  ))}
                </select>
                {owner && (
                  <NewRegisterButton companyId={ctx.company_id} registers={data.registers} onCreated={setRegister} />
                )}
                </div>
              </div>
              {owner && (
                <div>
                  <Label htmlFor="open-operator">Operador da sessão</Label>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <select
                    id="open-operator"
                    className="mt-1 h-10 w-full min-w-0 rounded-md border bg-background px-3"
                    value={selectedOperator}
                    onChange={(e) => setSelectedOperator(e.target.value)}
                  >
                    <option value={user.id}>Meu caixa · {operatorName(user.id)}</option>
                    {data.employees
                      .filter((e) => e.active && e.user_id !== user.id)
                      .map((e) => (
                        <option key={e.user_id} value={e.user_id}>
                          {e.name}
                        </option>
                      ))}
                  </select>
                  <Button type="button" variant="outline" className="mt-1 h-10 shrink-0" onClick={() => setNewOperator((v) => !v)}>
                    <Plus /> Novo operador
                  </Button>
                  </div>
                  {newOperator && (
                    <NewOperatorForm
                      companyId={ctx.company_id}
                      storeId={data.registers.find((r) => r.id === register)?.store_id ?? data.registers[0]?.store_id}
                      onCancel={() => setNewOperator(false)}
                      onCreated={(id) => { setSelectedOperator(id); setNewOperator(false); }}
                    />
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Somente usuários com permissão de caixa podem iniciar.
                  </p>
                </div>
              )}
              <Label htmlFor="opening">Fundo de troco (R$)</Label>
              <Input
                id="opening"
                type="number"
                step="0.01"
                min="0"
                required
                value={opening}
                onChange={(e) => setOpening(e.target.value)}
              />
              <Button className="w-full" type="submit" disabled={busy || !register}>
                {busy ? "Abrindo…" : "Confirmar abertura"}
              </Button>
            </form>
          )}
          {modal === "search" && (
            <div>
              <Label htmlFor="product-search">Nome, descrição ou código</Label>
              <Input
                id="product-search"
                autoFocus
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="mt-1 mb-4"
              />
              <div className="max-h-96 overflow-y-auto">
                {productMatches.map((p) => (
                  <button
                    key={p.id}
                    disabled={!session || blocked || observing}
                    onClick={() => addProduct(p)}
                    className="flex w-full items-center justify-between gap-4 border-b px-3 py-3 text-left hover:bg-primary/10 disabled:opacity-50"
                  >
                    <div>
                      <p className="font-semibold">{p.description}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {p.internal_code} · {p.barcode ?? "Sem código de barras"}
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold tabular">{brl(p.sale_price)}</span>
                  </button>
                ))}
                {!productMatches.length && (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Nenhum produto encontrado.
                  </p>
                )}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Exibindo até 60 resultados. Refine sua pesquisa.
              </p>
            </div>
          )}
          {modal === "operation" && op && (
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                await command
                  .mutateAsync({
                    action: op.action,
                    payload: {
                      ...(op.item ? { item_id: op.item.id } : opItemId ? { item_id: opItemId } : {}),
                      ...(op.action === "quantity"
                        ? { quantity: Number(amount) }
                        : ["discount", "price", "surcharge", "cash_in", "cash_out"].includes(
                              op.action,
                            )
                          ? { amount: Number(amount) }
                          : {}),
                      reason,
                    },
                  })
                  .then(() => setModal(""))
                  .catch(() => {});
              }}
            >
              {op.item && (
                <p className="rounded-lg bg-muted p-3 text-sm">
                  {op.item.description} · {qty(op.item.quantity)} × {brl(op.item.unit_price)} ={" "}
                  {brl(op.item.quantity * op.item.unit_price - op.item.discount)}
                </p>
              )}
              {op.action === "discount" && !op.item && cart && (
                <div>
                  <Label htmlFor="op-item">Produto do desconto</Label>
                  <select
                    id="op-item"
                    required={!supervisor}
                    className="mt-1 h-10 w-full rounded-md border bg-background px-3"
                    value={opItemId}
                    onChange={(e) => setOpItemId(e.target.value)}
                  >
                    <option value="">
                      {supervisor ? "Atendimento inteiro" : "Selecione o produto…"}
                    </option>
                    {cart.items.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.description} · {qty(i.quantity)} × {brl(i.unit_price)} ={" "}
                        {brl(i.quantity * i.unit_price - i.discount)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {["discount", "price", "surcharge", "cash_in", "cash_out", "quantity"].includes(
                op.action,
              ) && (
                <div>
                  <Label htmlFor="op-amount">
                    {op.action === "quantity" ? "Nova quantidade" : "Valor (R$)"}
                  </Label>
                  <Input
                    id="op-amount"
                    autoFocus
                    required
                    min={op.action === "quantity" ? "0.001" : "0"}
                    step={op.action === "quantity" ? "0.001" : "0.01"}
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
              )}
              <div>
                <Label htmlFor="op-reason">Motivo da operação</Label>
                <Textarea
                  id="op-reason"
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {supervisor
                  ? "A operação será aplicada e registrada no histórico."
                  : "Se a regra exigir supervisão, será enviada uma solicitação vinculada a esta venda."}
              </p>
              <Button className="w-full" disabled={busy} type="submit">
                {busy ? "Processando…" : "Confirmar operação"}
              </Button>
            </form>
          )}
          {modal === "quantity" && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                setModal("");
                focus();
              }}
            >
              <Label htmlFor="next-quantity">Quantidade do próximo registro</Label>
              <Input
                id="next-quantity"
                autoFocus
                type="number"
                min="0.001"
                step="0.001"
                required
                value={nextQty}
                onChange={(e) => setNextQty(e.target.value)}
              />
              <Button type="submit" className="w-full">
                Confirmar quantidade
              </Button>
            </form>
          )}
          {modal === "payment" && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-sidebar p-4 text-sidebar-foreground">
                  <p className="text-[11px] uppercase tracking-wide opacity-70">Total</p>
                  <p className="mt-1 text-2xl font-bold tabular">{brl(totals.total)}</p>
                </div>
                <div className={`rounded-xl border p-4 ${paySummary.missing > 0 ? "border-warning/60 bg-warning/15" : "border-success/50 bg-success/15"}`}>
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Falta receber</p>
                  <p className="mt-1 text-2xl font-bold tabular" data-testid="payment-missing">
                    {brl(paySummary.missing)}
                  </p>
                </div>
                <div className="rounded-xl border border-success/50 bg-success/15 p-4">
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Troco</p>
                  <p className="mt-1 text-2xl font-bold text-success tabular">{brl(paySummary.change)}</p>
                </div>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-success transition-all"
                  style={{ width: `${totals.total > 0 ? Math.min(100, ((totals.total - paySummary.missing) / totals.total) * 100) : 100}%` }}
                />
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold">1. Como o cliente vai pagar?</p>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      ["dinheiro", "Dinheiro", Banknote],
                      ["pix_manual", "Pix", QrCode],
                      ["debito_manual", "Débito", CreditCard],
                      ["credito_manual", "Crédito", CreditCard],
                      ["vale_alimentacao", "Vale-alim.", Wallet],
                      ["vale_refeicao", "Vale-ref.", UtensilsCrossed],
                      ["fiado", "Fiado", NotebookText],
                      ["outros", "Outros", CircleEllipsis],
                    ] as const
                  ).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMethod(key)}
                      className={`flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-3 text-sm font-semibold transition ${
                        method === key
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      <Icon className="size-6" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = Number(paymentAmount);
                  if (!Number.isFinite(n) || n <= 0) return;
                  if (method === "fiado" && (!creditCustomer || !creditDue)) {
                    toast.error("Escolha o cliente e o vencimento do fiado");
                    return;
                  }
                  command.mutate({
                    action: "payments",
                    payload: { payments: [...(cart?.payments ?? []), { method, amount: n, ...(method === "fiado" ? { customer_id: creditCustomer, due_date: creditDue } : {}) }] },
                  });
                  setPaymentAmount("");
                }}
                className="space-y-3"
              >
                <div>
                  <p className="mb-2 text-sm font-semibold">
                    2. {method === "fiado" ? "Quanto vai ficar fiado?" : "Quanto recebeu?"}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {paySummary.missing > 0 && (
                      <Button type="button" variant="outline" onClick={() => setPaymentAmount(paySummary.missing.toFixed(2))}>
                        Valor exato {brl(paySummary.missing)}
                      </Button>
                    )}
                    {method === "dinheiro" &&
                      [10, 20, 50, 100, 200]
                        .filter((v) => v > paySummary.missing)
                        .slice(0, 3)
                        .map((v) => (
                          <Button key={v} type="button" variant="outline" onClick={() => setPaymentAmount(String(v))}>
                            {brl(v)}
                          </Button>
                        ))}
                    {paySummary.missing > 0 && (
                      <Button type="button" variant="outline" onClick={() => setPaymentAmount((paySummary.missing / 2).toFixed(2))}>
                        Metade {brl(paySummary.missing / 2)}
                      </Button>
                    )}
                  </div>
                  <Input
                    id="pay-amount"
                    aria-label={method === "fiado" ? "Valor fiado" : "Valor recebido"}
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    autoFocus
                    className="mt-2 h-14 text-center text-2xl font-bold tabular"
                    placeholder="0,00"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                  />
                  {method === "dinheiro" && Number(paymentAmount) > paySummary.missing && paySummary.missing > 0 && (
                    <p className="mt-2 text-center text-sm font-semibold text-success">
                      Troco: {brl(Number(paymentAmount) - paySummary.missing)}
                    </p>
                  )}
                </div>
                <Button type="submit" size="pos" className="w-full" disabled={blocked || !(Number(paymentAmount) > 0)}>
                  <Plus /> Adicionar {Number(paymentAmount) > 0 ? brl(Number(paymentAmount)) : ""} em {PAY_LABELS[method]}
                </Button>
              </form>

              {(method === "debito_manual" || method === "credito_manual") && session && cart && <CieloCharge company={ctx.company_id} sessionId={session.id} saleToken={cart.sale_token} modality={method === "debito_manual" ? "debito" : "credito"} amount={Number(paymentAmount) > 0 ? Number(paymentAmount) : paySummary.missing} payments={cart.payments} userId={user.id} supervisor={supervisor} disabled={blocked || observing} onConfirmed={(payments) => command.mutate({ action: "payments", payload: { payments } })} />}
              {["pix_manual","debito_manual","credito_manual"].includes(method) && <PaymentInstitutions company={ctx.company_id} modality={method === "pix_manual" ? "pix" : method === "debito_manual" ? "debito" : "credito"} userId={user.id} supervisor={supervisor} />}
              {method === "fiado" && <div className="grid gap-3 sm:grid-cols-2">
                <div><Label htmlFor="credit-customer">Cliente do fiado</Label><select id="credit-customer" required value={creditCustomer} onChange={e=>setCreditCustomer(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3"><option value="">Selecione o cliente</option>{commercialRecords.filter(r=>r.kind==="customer"&&!['cancelado','inativo'].includes(r.status)).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
                <div><Label htmlFor="credit-due">Vencimento do fiado</Label><Input id="credit-due" type="date" required value={creditDue} onChange={e=>setCreditDue(e.target.value)}/></div>
                <p className="text-xs text-muted-foreground sm:col-span-2">Escolha cliente e vencimento antes de adicionar. Fiado não é dinheiro recebido; juros e tolerância seguem a configuração desta loja.</p>
                {punctualityPercent > 0 && (
                  <div className="rounded-lg border border-warning/60 bg-warning/10 p-3 text-sm sm:col-span-2">
                    {Number((cart?.commercial_context as Record<string, unknown> | undefined)?.["fiado_percent"] ?? 0) > 0 ? (
                      <p>
                        <strong>Preço a prazo aplicado nos itens</strong> (+{punctualityPercent}
                        % diluído em cada produto). Total {brl(totals.total)}; pagando até o
                        vencimento volta para{" "}
                        <strong>{brl(totals.total / (1 + punctualityPercent / 100))}</strong>.
                        Atrasado: total + multa de até 2% + juros de até 1% ao mês.
                      </p>
                    ) : (
                      <>
                        <p>
                          Compra de <strong>{brl(totals.total)}</strong> no fiado vira{" "}
                          <strong>{brl(totals.total * (1 + punctualityPercent / 100))}</strong>,
                          com o acréscimo de {punctualityPercent}% diluído no preço de cada
                          item. Pagando até o vencimento, volta para {brl(totals.total)}.
                        </p>
                        <Button
                          type="button"
                          className="mt-2"
                          disabled={!session}
                          onClick={async () => {
                            if (!session) return;
                            try {
                              await applyFiadoPrices({
                                data: {
                                  companyId: ctx.company_id,
                                  sessionId: session.id,
                                  percent: punctualityPercent,
                                },
                              });
                              await refresh();
                              toast.success("Preço a prazo aplicado nos itens");
                            } catch (e) {
                              toast.error(errMsg(e));
                            }
                          }}
                        >
                          Aplicar preço a prazo nos itens
                        </Button>
                      </>
                    )}
                  </div>
                )}
                {!supervisor && session && (
                  <div className="rounded-lg border border-warning/60 bg-warning/10 p-3 sm:col-span-2">
                    <p className="text-sm font-semibold">Cliente ainda não tem cadastro?</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Operador não cria cadastro. Deixe a venda em espera: o administrador cadastra
                      o cliente e você retoma esta venda para concluir no fiado.
                    </p>
                    <Input
                      className="mt-2"
                      placeholder="Nome do cliente (para o administrador identificar)"
                      value={standbyName}
                      onChange={(e) => setStandbyName(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      className="mt-2"
                      onClick={async () => {
                        const name = standbyName;
                        try {
                          await parkSale({
                            data: {
                              companyId: ctx.company_id,
                              sessionId: session.id,
                              needsCustomer: true,
                              customerName: name.trim() || undefined,
                            },
                          });
                          qc.invalidateQueries({ queryKey: ["parked-sales", ctx.company_id] });
                          qc.invalidateQueries({ queryKey: ["pdv", ctx.company_id] });
                          setModal("");
                          toast.success("Venda em espera. O administrador foi avisado na Central de autorizações");
                        } catch (e) {
                          toast.error(errMsg(e));
                        }
                      }}
                    >
                      Deixar em espera e avisar o administrador
                    </Button>
                  </div>
                )}
              </div>}

              {(cart?.payments ?? []).length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-semibold">Já recebido nesta venda</p>
                  <div className="space-y-2">
                    {(cart?.payments ?? []).map((p, i) => (
                      <div key={i} className="flex items-center justify-between rounded-lg border border-success/40 bg-success/5 px-3 py-2 text-sm">
                        <span className="font-medium">{PAY_LABELS[p.method]}{p.transaction_id ? " · confirmado pela Cielo" : ""}</span>
                        <span className="ml-auto mr-3 font-bold tabular">{brl(p.amount)}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={blocked}
                          aria-label={`Remover pagamento ${i + 1}`}
                          onClick={() =>
                            command.mutate({
                              action: "payments",
                              payload: { payments: cart?.payments.filter((_, index) => index !== i) },
                            })
                          }
                        >
                          <X />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {paySummary.missing === 0 && !paySummary.valid && (
                <p className="text-sm text-destructive">
                  Troco permitido somente sobre o valor recebido em dinheiro. Ajuste os pagamentos.
                </p>
              )}
              <Button
                size="pos"
                variant="success"
                className="w-full text-lg"
                disabled={!paySummary.valid || blocked || !cart?.items.length}
                onClick={() => command.mutate({ action: "finalize" })}
              >
                <Check />
                {busy
                  ? "Registrando…"
                  : paySummary.missing > 0
                    ? `Falta ${brl(paySummary.missing)} para finalizar`
                    : paySummary.change > 0
                      ? `Finalizar venda · troco ${brl(paySummary.change)}`
                      : "Finalizar venda"}
              </Button>
            </div>
          )}
          {modal === "close" && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                command.mutate({ action: "close", payload: { declared: Number(amount) } });
              }}
            >
              <div className="rounded-xl bg-muted p-4 text-sm">
                <p>
                  Fundo inicial: <strong>{brl(session?.opening_amount)}</strong>
                </p>
                <p className="mt-2">
                  Vendas finalizadas: <strong>{brl(summary.data?.sales_total)}</strong>
                </p>
                {Object.entries(PAY_LABELS).map(([key, label]) => (
                  <p key={key} className="mt-2">
                    {label}: <strong>{brl(summary.data?.payments[key])}</strong>
                  </p>
                ))}
                <p className="mt-3 border-t pt-3">
                  Dinheiro esperado: <strong>{brl(expected)}</strong>
                </p>
                <p className="mt-2">
                  Diferença:{" "}
                  <strong className={Number(amount) - expected < 0 ? "text-destructive" : ""}>
                    {brl(Number(amount) - expected)}
                  </strong>
                </p>
              </div>
              {!!cart?.items.length && (
                <p className="text-sm text-destructive">
                  Conclua ou cancele o atendimento atual antes de fechar.
                </p>
              )}
              <Label htmlFor="declared">Dinheiro contado no caixa (R$)</Label>
              <Input
                id="declared"
                required
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Ao confirmar, esta sessão será encerrada e a diferença ficará registrada.
              </p>
              <Button
                variant="destructive"
                className="w-full"
                disabled={blocked || !!cart?.items.length || amount === "" || !summary.data}
                type="submit"
              >
                Confirmar fechamento
              </Button>
              <p className="text-xs text-muted-foreground">
                {summary.isError
                  ? "Não foi possível conferir a sessão. Tente abrir a conferência novamente."
                  : summary.isPending
                    ? "Conferindo todas as vendas da sessão…"
                    : "Conferência calculada com todas as vendas e movimentações da sessão."}
              </p>
            </form>
          )}
          {modal === "receipt" &&
            (receipt ? (
              <>
                <Receipt
                  sale={receipt}
                  company={ctx.company_name}
                  operator={operatorName(receipt.operator_id)}
                />
                <Button onClick={() => window.print()}>
                  <Printer /> Imprimir comprovante
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setModal("");
                    focus();
                  }}
                >
                  Próximo atendimento
                </Button>
              </>
            ) : (
              <p>Carregando comprovante…</p>
            ))}
          {modal === "settings" && owner && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                settingsMutation.mutate();
              }}
            >
              {[
                { key: "merge_items" as const, label: "Agrupar registros do mesmo produto" },
                {
                  key: "require_removal_approval" as const,
                  label: "Exigir supervisão para cancelar item ou reduzir quantidade",
                },
                {
                  key: "allow_price_change" as const,
                  label: "Permitir alteração de preço com autorização",
                },
              ].map((field) => (
                <label
                  key={field.key}
                  className="flex items-start gap-3 rounded-lg border p-3 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={cfg[field.key]}
                    onChange={(e) => setCfg((c) => ({ ...c, [field.key]: e.target.checked }))}
                  />
                  {field.label}
                </label>
              ))}
              <Label htmlFor="discount-limit">Limite de desconto do operador (%)</Label>
              <Input
                id="discount-limit"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={cfg.operator_discount_percent}
                onChange={(e) =>
                  setCfg((c) => ({ ...c, operator_discount_percent: Number(e.target.value) }))
                }
              />
              <p className="text-xs text-muted-foreground">
                Acima do limite, o gerente ou proprietário precisa autorizar. Permissões dos
                funcionários continuam na área Funcionários.
              </p>
              <Button type="submit" className="w-full" disabled={settingsMutation.isPending}>
                Salvar regras
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
