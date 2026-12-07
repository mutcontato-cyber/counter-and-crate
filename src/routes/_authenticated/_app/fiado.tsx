import { createFileRoute, redirect } from "@tanstack/react-router";
import { companyQuery, useCompany } from "@/hooks/use-company";
import { creditQuery } from "@/lib/credit";
import { can } from "@/lib/roles";
import { CreditPanel } from "@/components/pdv/CreditPanel";
import { PageHeader } from "@/components/app/AppShell";
export const Route=createFileRoute("/_authenticated/_app/fiado")({
 validateSearch:s=>({page:Math.max(0,Math.floor(Number(s['page'])||0))}),
 loaderDeps:({search})=>search,
 beforeLoad:async({context})=>{const c=await context.queryClient.ensureQueryData(companyQuery);if(!can(c.roles,"see_finance"))throw redirect({to:"/painel"});return{creditCompany:c.company_id!};},
 loader:async({context,deps})=>{await context.queryClient.ensureQueryData(creditQuery(context.creditCompany,deps.page));},
 head:()=>({meta:[{title:"Fiado e valores a receber — MutPDV"},{name:"description",content:"Acompanhe compras fiadas, vencimentos e recebimentos."},{property:"og:title",content:"Fiado — MutPDV"},{property:"og:description",content:"Controle de valores a receber."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"}]}),
 errorComponent:()=> <p className="p-6">Não foi possível carregar o fiado. Atualize a página para tentar novamente.</p>,
 notFoundComponent:()=> <p>Fiado não encontrado.</p>,
 component:Fiado,
});
function Fiado(){const c=useCompany();const{page}=Route.useSearch();const navigate=Route.useNavigate();return <><PageHeader title="Fiado e valores a receber" description="Vendas com vencimento e condições registradas por loja."/><CreditPanel company={c.company_id} page={page} onPage={page=>navigate({search:{page}})} canSettle={c.roles.some(r=>['proprietario','gerente_geral'].includes(r))}/></>;}
