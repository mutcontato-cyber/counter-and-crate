import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Bell, ChevronDown, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { can, ROLE_LABELS } from "@/lib/roles";
import { businessQuery } from "@/lib/business-queries";
import { DEFAULT_BUSINESS } from "@/lib/business";
import { MODULES, NAV_GROUPS, type ModuleDef } from "./modules";
import { BrandLogo } from "./BrandLogo";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { SefazStatusDialog } from "./SefazStatusDialog";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function AppShell({ children }: { children: ReactNode }) {
  const ctx = useCompany();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const pathname = useRouterState({ select: state => state.location.pathname });
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const isOwner = can(ctx.roles, "approve");
  const businessData=useQuery(businessQuery(ctx.company_id));
  const business=businessData.data?.business??DEFAULT_BUSINESS;

  const SIDEBAR_KEY = "mutpdv:sidebar-hidden";
  useEffect(() => {
    try { setHidden(localStorage.getItem(SIDEBAR_KEY) === "1"); } catch { /* storage indisponível */ }
  }, []);
  const setSidebarHidden = (value: boolean) => {
    setHidden(value);
    try { localStorage.setItem(SIDEBAR_KEY, value ? "1" : "0"); } catch { /* storage indisponível */ }
  };

  const pending = useQuery({
    queryKey: ["pending_count", ctx.company_id],
    enabled: isOwner,
    queryFn: async () => {
      const { count } = await supabase.from("authorization_requests").select("id", { count: "exact", head: true })
        .eq("company_id", ctx.company_id).eq("status", "pendente");
      return count ?? 0;
    },
  });

  useEffect(() => {
    const ch = supabase.channel(`auth-req-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "authorization_requests", filter: `company_id=eq.${ctx.company_id}` }, (p) => {
        qc.invalidateQueries({ queryKey: ["pending_count"] });
        qc.invalidateQueries({ queryKey: ["authorizations"] });
        qc.invalidateQueries({ queryKey: ["my_auths"] });
        if (isOwner && p.eventType === "INSERT" && (p.new as { status?: string }).status === "pendente") toast.info("Nova solicitação de autorização");
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [ctx.company_id, isOwner, qc]);

  async function signOut() {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const visible = MODULES.filter(m => (!m.cap || can(ctx.roles, m.cap)) && (!(["Estoque","Inventários","Prevenção de perdas","Fornecedores","Compras"].includes(m.label)) || business.features.products) && (m.label!=="Clientes"||business.features.customers));
  const matches = (m: ModuleDef) => m.to ? pathname === m.to || pathname.startsWith(`${m.to}/`) : pathname === `/modulo/${m.slug}`;
  const renderLink = (m: ModuleDef) => {
        const inner = (
          <>
            <m.icon className="size-4 shrink-0" />
            <span className="flex-1 truncate">{m.label==="Produtos"?business.labels.catalog:m.label}</span>
            {m.stage && <span className="rounded bg-sidebar-border px-1.5 text-[10px] uppercase opacity-70">Etapa {m.stage}</span>}
            {m.to === "/autorizacoes" && isOwner && (pending.data ?? 0) > 0 && (
              <span className="rounded-full bg-sidebar-primary px-2 text-xs font-bold text-sidebar-primary-foreground">{pending.data}</span>
            )}
          </>
        );
        const cls = "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
        const active = "bg-sidebar-accent text-sidebar-accent-foreground font-semibold";
        if(m.label==="Monitorar caixas") return <Link key={m.label} to="/pdv" search={{view:"monitoramento",resource:"",page:0,caixa:"",operator:"",action:"",status:"",from:"",to:""}} className={cls} onClick={()=>setOpen(false)}>{inner}</Link>;
        if(m.label==="Clientes") return <Link key={m.label} to="/pdv" search={{view:"cadastros",resource:"customer",page:0,caixa:"",operator:"",action:"",status:"",from:"",to:""}} className={cls} onClick={()=>setOpen(false)}>{inner}</Link>;
        return m.to ? (
          <Link key={m.label} to={m.to} onClick={() => setOpen(false)} className={cls} activeProps={{ className: active }}>{inner}</Link>
        ) : (
          <Link key={m.label} to="/modulo/$slug" params={{ slug: m.slug ?? "" }} onClick={() => setOpen(false)} className={cn(cls, "opacity-60", matches(m) && active)}>{inner}</Link>
        );
  };
  const nav = (
    <nav aria-label="Menu principal" className="no-scrollbar flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-4">
      {visible.filter(m => m.label === "Dashboard").map(renderLink)}
      {NAV_GROUPS.map(group => {
        const items = visible.filter(m => group.labels.includes(m.label));
        if (!items.length && !group.to) return null;
        const active = items.some(matches) || pathname === group.to;
        const isExpanded = expanded[group.label] ?? active;
        const toggle = () => setExpanded(e => ({ ...e, [group.label]: !isExpanded }));
        return <div key={group.label}>
          <div className={cn("flex min-h-10 items-center rounded-md text-sidebar-foreground", active && "bg-sidebar-accent")}>
            {group.to ? <Link to={group.to} onClick={() => setOpen(false)} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-sm font-medium"><group.icon className="size-4 shrink-0"/><span>{group.label}</span></Link> : <Button type="button" variant="ghost" onClick={toggle} aria-expanded={isExpanded} aria-controls={`nav-${group.label}`} className="h-10 min-w-0 flex-1 justify-start gap-3 px-3 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"><group.icon className="size-4 shrink-0"/><span className="flex-1 text-left">{group.label}</span><ChevronDown className={cn("size-4 transition-transform", isExpanded && "rotate-180")} /></Button>}
            {group.to && <Button type="button" variant="ghost" size="icon" aria-label={`Expandir ${group.label}`} aria-expanded={isExpanded} aria-controls={`nav-${group.label}`} onClick={toggle} className="size-9 shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"><ChevronDown className={cn("size-4 transition-transform", isExpanded && "rotate-180")} /></Button>}
          </div>
          {isExpanded && <div id={`nav-${group.label}`} className="ml-5 mt-1 space-y-0.5 border-l border-sidebar-border pl-2">{items.map(renderLink)}</div>}
        </div>;
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      {(!hidden || open) && (
      <aside className={cn("fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-sidebar transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex items-center justify-between px-5 py-5">
          <Link to="/painel" className="min-w-0 font-display text-lg font-semibold text-sidebar-foreground">
            <BrandLogo surface="dark" height={34} />
          </Link>
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" onClick={() => setSidebarHidden(true)} aria-label="Ocultar menu lateral" className="hidden text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground md:inline-flex">
              <PanelLeftClose className="size-5" />
            </Button>
            <button className="text-sidebar-foreground md:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu"><X className="size-5" /></button>
          </div>
        </div>
        <div className="mx-3 mb-3 rounded-lg bg-sidebar-accent px-3 py-2 text-xs text-sidebar-foreground">
          <div className="truncate font-semibold">{ctx.company_name}</div>
          <div className="truncate opacity-70">{ctx.employee?.name} · {ctx.roles.map((r) => ROLE_LABELS[r]).join(", ")}</div>
          <ChangePasswordDialog />
          {isOwner && <SefazStatusDialog companyId={ctx.company_id} />}
        </div>
        {nav}
        <div className="m-3 flex items-center justify-between gap-2">
          <button onClick={() => setSidebarHidden(true)} className="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent md:flex">
            <PanelLeftClose className="size-4" /> Ocultar menu
          </button>
          <button onClick={signOut} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent">
            <LogOut className="size-4" /> Sair
          </button>
        </div>
      </aside>
      )}
      {open && <div className="fixed inset-0 z-30 bg-foreground/40 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        {hidden && (
          <div className="sticky top-0 z-20 hidden h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur md:flex">
            <Button type="button" variant="outline" size="sm" onClick={() => setSidebarHidden(false)} aria-label="Mostrar menu lateral">
              <PanelLeftOpen className="size-4" /> Mostrar menu
            </Button>
            <Link to="/painel" className="font-display text-sm font-semibold">
              <BrandLogo height={24} />
            </Link>
          </div>
        )}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/90 px-4 py-3 backdrop-blur md:hidden">
          <button onClick={() => setOpen(true)} aria-label="Abrir menu"><Menu className="size-5" /></button>
          <BrandLogo height={24} />
          <Link to="/autorizacoes" className="relative" aria-label="Autorizações">
            <Bell className="size-5" />
            {isOwner && (pending.data ?? 0) > 0 && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-destructive" />}
          </Link>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold md:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border bg-card p-5 shadow-card", className)}>{children}</div>;
}
