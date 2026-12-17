import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Clock, Loader2, Mail, MailCheck, ShieldCheck } from "lucide-react";
import { requestPasswordRecovery } from "@/lib/recovery-mail.functions";
import { AuthShell } from "@/components/app/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Recuperar senha — MutPDV" },
      { name: "description", content: "Recupere com segurança o acesso à sua conta MutPDV." },
      { property: "og:title", content: "Recuperar senha — MutPDV" },
      {
        property: "og:description",
        content: "Recupere com segurança o acesso à sua conta MutPDV.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ForgotPasswordPage,
});

const NOTES = [
  { icon: Mail, text: "O link chega de contato@mutpdv.com.br" },
  { icon: Clock, text: "Ele vale uma única vez e expira em pouco tempo" },
  { icon: ShieldCheck, text: "Nunca pedimos sua senha por e-mail, telefone ou mensagem" },
];

const RESEND_SECONDS = 60;

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const requestRecovery = useServerFn(requestPasswordRecovery);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  async function requestLink() {
    setBusy(true);
    setError("");
    try {
      // O e-mail de recuperação sai sempre pelo servidor da empresa
      // (contato@mutpdv.com.br). Sem envio reserva por outro remetente:
      // se o envio próprio falhar, a pessoa tenta de novo em instantes.
      const result = await requestRecovery({ data: { email: email.trim() } });
      if (result.mode === "default") {
        setError("Não foi possível enviar o e-mail agora. Tente novamente em instantes.");
        return;
      }
      setSent(true);
      setResendIn(RESEND_SECONDS);
    } catch {
      setError("Não foi possível enviar o e-mail agora. Tente novamente em instantes.");
    } finally {
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void requestLink();
  }

  const shell = (children: React.ReactNode) => (
    <AuthShell
      headline={
        <>
          Esqueceu a senha? A gente <span className="text-primary">resolve</span>.
        </>
      }
      description="Informe o e-mail da sua conta e enviamos um link para você criar uma nova senha, sem precisar falar com ninguém."
      notes={NOTES}
    >
      {children}
    </AuthShell>
  );

  if (sent) {
    return shell(
      <div className="space-y-5">
        <span className="flex size-12 items-center justify-center rounded-full bg-green-600/10 text-green-700">
          <MailCheck className="size-6" />
        </span>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold">Confira seu e-mail</h1>
          <p role="status" className="text-sm leading-relaxed text-muted-foreground">
            Se <strong className="font-semibold text-foreground">{email.trim()}</strong> estiver
            cadastrado, você receberá um e-mail de{" "}
            <strong className="font-semibold text-foreground">contato@mutpdv.com.br</strong> com o
            link para criar uma nova senha.
          </p>
        </div>
        <ol className="space-y-2.5 text-sm text-muted-foreground">
          {[
            "Abra o e-mail que enviamos (confira também a caixa de spam)",
            "Clique no link — ele vale uma única vez e expira em pouco tempo",
            "Crie a nova senha e entre normalmente",
          ].map((step, index) => (
            <li key={step} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-foreground">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        <div className="space-y-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-xl"
            disabled={busy || resendIn > 0}
            onClick={() => void requestLink()}
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Reenviando…
              </>
            ) : resendIn > 0 ? (
              `Não chegou? Reenviar em ${resendIn}s`
            ) : (
              "Não chegou? Reenviar o link"
            )}
          </Button>
          <button
            type="button"
            className="block w-full text-center text-sm text-primary underline underline-offset-4"
            onClick={() => {
              setSent(false);
              setError("");
              setResendIn(0);
            }}
          >
            Usar outro e-mail
          </button>
        </div>
        <Link
          to="/auth"
          className="block text-center text-sm text-primary underline underline-offset-4"
        >
          Voltar para entrar
        </Link>
      </div>,
    );
  }

  return shell(
    <>
      <h1 className="text-2xl font-semibold">Recuperar senha</h1>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Informe o e-mail da sua conta. Enviaremos um link seguro, do nosso próprio endereço, para
        você criar uma nova senha.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="recovery-email">E-mail da conta</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute inset-y-0 left-3.5 my-auto size-4.5 text-muted-foreground" />
            <Input
              id="recovery-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              autoFocus
              placeholder="voce@suaempresa.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 rounded-xl pl-11"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Use o mesmo e-mail com que você entra no MutPDV.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        <Button
          type="submit"
          className="h-11 w-full rounded-xl text-base font-semibold"
          disabled={busy || !email.trim()}
        >
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Enviando…
            </>
          ) : (
            "Enviar link de recuperação"
          )}
        </Button>
      </form>

      <p className="mt-5 text-center text-xs leading-relaxed text-muted-foreground">
        Funcionários entram com o acesso criado pelo proprietário. Se você não tem acesso ao
        e-mail da conta, peça ajuda a ele.
      </p>
      <Link
        to="/auth"
        className="mt-3 block text-center text-sm text-primary underline underline-offset-4"
      >
        Voltar para entrar
      </Link>
    </>,
  );
}
