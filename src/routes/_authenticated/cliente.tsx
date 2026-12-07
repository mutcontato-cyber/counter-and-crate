import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { creditQuery } from "@/lib/credit";
import { CreditPanel } from "@/components/pdv/CreditPanel";
import { BrandLogo } from "@/components/app/BrandLogo";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/lib/format";
export const Route=createFileRoute("/_authenticated/cliente")({
 validateSearch:s=>({page:Math.max(0,Math.floor(Number(s['page'])||0)),convite:typeof s['convite']==='string'?s['convite']:""}),loaderDeps:({search})=>({page:search.page}),
 loader:async({context,deps})=>{await context.queryClient.ensureQueryData(creditQuery(null,deps.page));},
 head:()=>({meta:[{title:"Minhas compras e fiado — MutPDV"},{name:"description",content:"Consulte suas compras, estabelecimentos, vencimentos e saldo."},{property:"og:title",content:"Minhas compras — MutPDV"},{property:"og:description",content:"Seu histórico de fiado com privacidade."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"}]}),
 errorComponent:()=> <p className="p-6">Não foi possível carregar suas compras. Atualize a página.</p>,notFoundComponent:()=> <p>Painel não encontrado.</p>,component:CustomerPortal,
});
function CustomerPortal(){const{page,convite}=Route.useSearch();const navigate=Route.useNavigate();const qc=useQueryClient();const user=Route.useRouteContext().user;
 const claim=useMutation({mutationFn:async()=>{const r=await supabase.rpc('credit_claim',{p_token:convite});if(r.error)throw r.error;},onSuccess:async()=>{await qc.invalidateQueries({queryKey:['credit']});await navigate({search:{page:0,convite:""},replace:true});toast.success('Estabelecimento vinculado ao seu painel');},onError:e=>toast.error(errMsg(e))});
 async function leave(){await qc.cancelQueries();qc.clear();await supabase.auth.signOut();await navigate({to:'/acesso-cliente',search:{convite:""},replace:true});}
 return <div className="min-h-screen bg-muted/40"><header className="border-b bg-card"><div className="mx-auto flex max-w-5xl items-center justify-between gap-4 p-5"><BrandLogo height={30}/><Button variant="outline" onClick={leave}>Sair</Button></div></header><main className="mx-auto max-w-5xl p-5 sm:p-8"><h1 className="text-2xl font-semibold">Minhas compras e fiado</h1><p className="mb-6 mt-2 text-sm text-muted-foreground">{user.email} · consulte suas compras por estabelecimento, saldo e juros.</p>{convite&&<div className="mb-5 rounded-xl border bg-card p-5"><p className="mb-3">Confirme o convite da loja para consultar as compras vinculadas ao seu e-mail.</p><Button disabled={claim.isPending} onClick={()=>claim.mutate()}>Vincular estabelecimento</Button></div>}<CreditPanel company={null} page={page} onPage={page=>navigate({search:prev=>({...prev,page})})}/><Link to="/" className="mt-6 block text-sm text-primary">Conheça o MutPDV</Link></main></div>;
}
