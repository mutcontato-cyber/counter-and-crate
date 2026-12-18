import {
  LayoutDashboard, ScanBarcode, Users, ShieldCheck, Package, Boxes, ClipboardList, ShieldAlert, ShoppingCart,
  Truck, FileText, Wallet, CreditCard, Percent, Tags, BadgePercent, LineChart, Contact, Target, FileBarChart,
  Bot, Store, Settings, History, Monitor, type LucideIcon,
} from "lucide-react";
import type { Capability } from "@/lib/roles";

export type ModuleDef = { label: string; icon: LucideIcon; to?: string; slug?: string; stage?: number; cap?: Capability };

export const MODULES: ModuleDef[] = [
  { label: "Dashboard", icon: LayoutDashboard, to: "/painel" },
  { label: "Frente de caixa", icon: ScanBarcode, to: "/pdv", cap: "operate_pos" },
  { label: "Monitorar caixas", icon: Monitor, to: "/pdv", cap: "approve" },
  { label: "Funcionários", icon: Users, to: "/funcionarios", cap: "manage_employees" },
  { label: "Autorizações", icon: ShieldCheck, to: "/autorizacoes" },
  { label: "Produtos", icon: Package, to: "/produtos" },
  { label: "Custos mensais", icon: Wallet, to: "/custos", cap: "manage_master" },
  { label: "Estoque", icon: Boxes, to: "/estoque" },
  { label: "Inventários", icon: ClipboardList, to: "/inventarios", cap: "count_inventory" },
  { label: "Prevenção de perdas", icon: ShieldAlert, slug: "prevencao-perdas", stage: 2 },
  { label: "Compras", icon: ShoppingCart, slug: "compras", stage: 2 },
  { label: "Fornecedores", icon: Truck, to: "/fornecedores" },
  { label: "Notas fiscais de entrada", icon: FileText, to: "/notas-entrada", cap: "stock_entry" },
  { label: "Análise financeira", icon: LineChart, to: "/financeiro" },
  { label: "Fiado e valores a receber", icon: Wallet, to: "/fiado", cap: "see_finance" },
  { label: "Central de Pagamentos", icon: CreditCard, to: "/pagamentos", cap: "see_finance" },
  { label: "Auditoria de taxas", icon: Percent, slug: "auditoria-taxas", stage: 4 },
  { label: "Precificação", icon: Tags, slug: "precificacao", stage: 3 },
  { label: "Promoções", icon: BadgePercent, slug: "promocoes", stage: 3 },
  { label: "Inteligência comercial", icon: LineChart, slug: "inteligencia", stage: 3 },
  { label: "Cadastros / Clientes", icon: Contact, to: "/pdv", cap: "approve" },
  { label: "Metas", icon: Target, slug: "metas", stage: 3 },
  { label: "Relatórios", icon: FileBarChart, slug: "relatorios", stage: 3 },
  { label: "Assistente de IA", icon: Bot, slug: "assistente-ia", stage: 5 },
  { label: "Lojas", icon: Store, to: "/lojas", cap: "manage_master" },
  { label: "Configurações", icon: Settings, to: "/configuracoes", cap: "manage_master" },
  { label: "Auditoria e segurança", icon: History, to: "/auditoria", cap: "see_audit" },
];

export type NavigationGroup = { label: string; icon: LucideIcon; labels: string[]; to?: string };
export const NAV_GROUPS: NavigationGroup[] = [
  { label: "Operação", icon: ScanBarcode, labels: ["Frente de caixa", "Monitorar caixas", "Autorizações", "Cadastros / Clientes"] },
  { label: "Produtos e estoque", icon: Package, labels: ["Produtos", "Estoque", "Inventários", "Prevenção de perdas"] },
  { label: "Compras", icon: ShoppingCart, labels: ["Compras", "Notas fiscais de entrada", "Fornecedores"] },
  { label: "Financeiro", icon: Wallet, to: "/financeiro", labels: ["Análise financeira", "Custos mensais", "Fiado e valores a receber", "Central de Pagamentos", "Auditoria de taxas"] },
  { label: "Comercial", icon: Tags, labels: ["Precificação", "Promoções"] },
  { label: "Análises", icon: LineChart, labels: ["Inteligência comercial", "Metas", "Relatórios", "Assistente de IA"] },
  { label: "Administração", icon: Settings, labels: ["Funcionários", "Lojas", "Configurações", "Auditoria e segurança"] },
];
