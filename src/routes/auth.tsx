import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { isPhoneLogin, toLoginEmail } from "@/lib/login-id";
import { useServerFn } from "@tanstack/react-start";
import { signInWithPhone } from "@/lib/phone-auth.functions";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { errMsg } from "@/lib/format";
import { BrandLogo } from "@/components/app/BrandLogo";
import { Boxes, ShieldCheck, ShoppingCart } from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — MutPDV" },
      { name: "description", content: "Acesse o sistema de gestão do seu supermercado." },
      { property: "og:title", content: "Entrar — MutPDV" },
      { property: "og:description", content: "Acesse o sistema de gestão do seu supermercado." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const HIGHLIGHTS = [
  { icon: ShoppingCart, text: "Venda no caixa em segundos, com o estoque baixando sozinho" },
  { icon: Boxes, text: "Preços, compras e perdas sempre atualizados" },
  { icon: ShieldCheck, text: "Fiado, contas e relatórios sob controle" },
];

function AuthPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const phoneSignIn = useServerFn(signInWithPhone);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) navigate({ to: "/painel", replace: true }); });
  }, [navigate]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    let error: { message: string } | null = null;
    if (isPhoneLogin(email)) {
      try {
        const r = await phoneSignIn({ data: { phone: email, password } });
        if (r.ok) ({ error } = await supabase.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token }));
        else {
          // Older phone-only accounts still sign in with their internal login.
          ({ error } = await supabase.auth.signInWithPassword({ email: toLoginEmail(email), password }));
        }
      } catch (err) { error = { message: errMsg(err) }; }
    } else {
      ({ error } = await supabase.auth.signInWithPassword({ email: toLoginEmail(email), password }));
    }
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    navigate({ to: "/painel", replace: true });
  }
  async function signUp(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + "/painel" } });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    if (data.session) return navigate({ to: "/onboarding", replace: true });
    setSent(true);
  }
  async function google() {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
    if (r.error) { toast.error(errMsg(r.error)); return; }
    if (r.redirected) return;
    navigate({ to: "/painel", replace: true });
  }

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-hero p-12 text-hero-foreground md:flex md:flex-col md:justify-between">
        <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-primary/25 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -right-28 h-[26rem] w-[26rem] rounded-full bg-accent/20 blur-3xl" />

        <BrandLogo surface="dark" height={46} className="relative self-start" />

        <div className="relative max-w-md space-y-8">
          <h2 className="font-display text-4xl leading-tight">
            Cada centavo do <span className="text-primary">caixa</span>, cada item da <span className="text-primary">MUTPDV
</span> — registrado.
          </h2>
          <ul className="space-y-4">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-hero-muted">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-hero-border bg-hero-surface text-primary">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-sm text-hero-muted">Funcionários entram com o acesso criado pelo proprietário.</p>
      </div>

      <div className="flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-card sm:p-8">
          <BrandLogo height={30} className="mb-6 md:hidden" />
          <h1 className="text-2xl font-semibold">Acesse sua conta</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tab === "in" ? "Entre com seu e-mail ou telefone." : "Crie a conta da sua empresa em poucos passos."}
          </p>

          {sent ? (
            <div className="mt-6 rounded-xl border bg-secondary/50 p-5 text-sm">
              Enviamos um link de confirmação para <b>{email}</b>. Confirme o e-mail para entrar e cadastrar sua empresa.
            </div>
          ) : (
            <Tabs value={tab} onValueChange={(v) => setTab(v as "in" | "up")} className="mt-6">
              <TabsList className="mb-5 grid w-full grid-cols-2 rounded-xl p-1">
                <TabsTrigger value="in" className="rounded-lg py-2">Entrar</TabsTrigger>
                <TabsTrigger value="up" className="rounded-lg py-2">
                  <span className="lg:hidden">Criar conta</span>
                  <span className="hidden lg:inline">Criar conta de proprietário</span>
                </TabsTrigger>
              </TabsList>
              {(["in", "up"] as const).map((mode) => (
                <TabsContent key={mode} value={mode} className="mt-0">
                  <form onSubmit={mode === "in" ? signIn : signUp} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor={`e-${mode}`}>{mode === "in" ? "E-mail ou telefone" : "E-mail"}</Label>
                      <Input
                        id={`e-${mode}`}
                        type={mode === "in" ? "text" : "email"}
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="h-11 rounded-xl"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`p-${mode}`}>Senha</Label>
                      <Input
                        id={`p-${mode}`}
                        type="password"
                        required
                        minLength={6}
                        autoComplete={mode === "in" ? "current-password" : "new-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="h-11 rounded-xl"
                      />
                    </div>
                    <Button type="submit" className="h-11 w-full rounded-xl text-base font-semibold" disabled={busy}>
                      {mode === "in" ? "Entrar" : "Criar conta"}
                    </Button>
                  </form>
                  {mode === "in" && (
                    <Link to="/forgot-password" className="mt-3 block text-center text-sm text-primary underline underline-offset-4">
                      Esqueci minha senha
                    </Link>
                  )}
                </TabsContent>
              ))}

              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                ou
                <span className="h-px flex-1 bg-border" />
              </div>

              <Button variant="google" className="h-11 w-full rounded-xl" onClick={google} type="button">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
                Continuar com Google
              </Button>
            </Tabs>
          )}
        </div>
      </div>
    </div>
  );
}
