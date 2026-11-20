import {
  LayoutDashboard, ScanBarcode, Users, ShieldCheck, Package, Boxes, ClipboardList, ShieldAlert, ShoppingCart,
  Truck, FileText, Wallet, CreditCard, Percent, Tags, BadgePercent, LineChart, Contact, Target, FileBarChart,
  Bot, Store, Settings, History, type LucideIcon,
} from "lucide-react";
import type { Capability } from "@/lib/roles";

export type ModuleDef = { label: string; icon: LucideIcon; to?: string; slug?: string; stage?: number; cap?: Capability };

export const MODULES: ModuleDef[] = [
  { label: "Dashboard", icon: LayoutDashboard, to: "/painel" },
  { label: "Frente de caixa", icon: ScanBarcode, to: "/pdv", cap: "operate_pos" },
  { label: "Funcionários", icon: Users, to: "/funcionarios", cap: "manage_employees" },
  { label: "Autorizações", icon: ShieldCheck, to: "/autorizacoes" },
  { label: "Produtos", icon: Package, to: "/produtos" },
  { label: "Custos mensais", icon: Wallet, to: "/custos", cap: "manage_master" },
  { label: "Estoque", icon: Boxes, to: "/estoque" },
  { label: "Inventários", icon: ClipboardList, to: "/inventarios", cap: "count_inventory" },
  { label: "Prevenção de perdas", icon: ShieldAlert, slug: "prevencao-perdas", stage: 2 },
  { label: "Compras", icon: ShoppingCart, slug: "compras", stage: 2 },
  { label: "Fornecedores", icon: Truck, to: "/fornecedores" },
  { label: "Notas fiscais", icon: FileText, slug: "notas-fiscais", stage: 4 },
  { label: "Financeiro", icon: Wallet, slug: "financeiro", stage: 3 },
  { label: "Cartões e Pix", icon: CreditCard, slug: "cartoes-pix", stage: 4 },
  { label: "Auditoria de taxas", icon: Percent, slug: "auditoria-taxas", stage: 4 },
  { label: "Precificação", icon: Tags, slug: "precificacao", stage: 3 },
  { label: "Promoções", icon: BadgePercent, slug: "promocoes", stage: 3 },
  { label: "Inteligência comercial", icon: LineChart, slug: "inteligencia", stage: 3 },
  { label: "Clientes", icon: Contact, slug: "clientes", stage: 5 },
  { label: "Metas", icon: Target, slug: "metas", stage: 3 },
  { label: "Relatórios", icon: FileBarChart, slug: "relatorios", stage: 3 },
  { label: "Assistente de IA", icon: Bot, slug: "assistente-ia", stage: 5 },
  { label: "Lojas", icon: Store, to: "/lojas", cap: "manage_master" },
  { label: "Configurações", icon: Settings, to: "/configuracoes", cap: "manage_master" },
  { label: "Auditoria e segurança", icon: History, to: "/auditoria", cap: "see_audit" },
];
