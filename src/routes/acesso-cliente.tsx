import { useServerFn } from '@tanstack/react-start';
import { signInWithPhone } from '@/lib/phone-auth.functions';
import { isPhoneLogin } from '@/lib/login-id';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BrandLogo } from "@/components/app/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errMsg } from "@/lib/format";
export const Route=createFileRoute('/acesso-cliente')({validateSearch:s=>({convite:typeof s['convite']==='string'?s['convite']:""}),head:()=>({meta:[{title:'Acesso do cliente — MutPDV'},{name:'description',content:'Entre para consultar suas compras e dívidas com os estabelecimentos.'},{property:'og:title',content:'Acesso do cliente — MutPDV'},{property:'og:description',content:'Seu painel privado de compras e fiado.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:CustomerAccess});
function CustomerAccess(){const{convite}=Route.useSearch();const navigate=Route.useNavigate();const[email,setEmail]=useState('');const[password,setPassword]=useState('');const[signup,setSignup]=useState(false);const[busy,setBusy]=useState(false);const phoneSignIn=useServerFn(signInWithPhone);const[message,setMessage]=useState('');
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setMessage('');try{
 if(signup){const{data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+'/acesso-cliente?convite='+encodeURIComponent(convite)}});if(error)throw error;if(!data.session){setMessage('Confirme seu e-mail e volte ao convite da loja para acessar suas compras.');return;}}
 else if(isPhoneLogin(email)){const r=await phoneSignIn({data:{phone:email,password}});if(!r.ok)throw new Error(r.error);const{error}=await supabase.auth.setSession({access_token:r.access_token,refresh_token:r.refresh_token});if(error)throw error;}
 else {const{error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;}
 await navigate({to:'/cliente',search:{page:0,convite},replace:true});
 }catch(e){setMessage(errMsg(e));}finally{setBusy(false);}}
 return <main className="flex min-h-screen items-center justify-center bg-muted/40 p-6"><section className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-card"><BrandLogo height={34}/><h1 className="mt-7 text-2xl font-semibold">Acesso do cliente</h1><p className="my-4 text-sm text-muted-foreground">Use o mesmo e-mail informado à loja. O convite da loja é necessário para vincular suas compras; não cria acesso administrativo.</p><form onSubmit={submit} className="space-y-4"><div><Label htmlFor="customer-email">{signup?'E-mail do cliente':'E-mail ou telefone'}</Label><Input id="customer-email" type={signup?'email':'text'} required value={email} onChange={e=>setEmail(e.target.value)}/></div><div><Label htmlFor="customer-password">Senha</Label><Input id="customer-password" type="password" minLength={6} required value={password} onChange={e=>setPassword(e.target.value)}/></div>{message&&<p role="status" className="text-sm">{message}</p>}<Button disabled={busy} className="w-full">{signup?'Criar conta de cliente':'Entrar no painel'}</Button><Button type="button" variant="outline" className="w-full" onClick={()=>setSignup(!signup)}>{signup?'Já tenho conta':'Criar minha conta'}</Button></form><Link to="/forgot-password" className="mt-4 block text-sm text-primary">Esqueci minha senha</Link><Link to="/cliente" search={{page:0,convite}} className="mt-3 block text-sm text-primary">Já estou conectado: abrir meu painel</Link></section></main>;
}
