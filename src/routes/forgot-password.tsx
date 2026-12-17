import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { requestPasswordRecovery } from "@/lib/recovery-mail.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({ meta: [
    { title: "Recuperar senha — MutPDV" },
    { name: "description", content: "Recupere com segurança o acesso à sua conta MutPDV." },
    { property: "og:title", content: "Recuperar senha — MutPDV" },
    { property: "og:description", content: "Recupere com segurança o acesso à sua conta MutPDV." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const requestRecovery = useServerFn(requestPasswordRecovery);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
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
    } catch {
      setError("Não foi possível enviar o e-mail agora. Tente novamente em instantes.");
    } finally { setBusy(false); }
  }

  return <main className="flex min-h-screen items-center justify-center bg-background p-6">
    <section className="w-full max-w-sm rounded-xl border bg-card p-6 space-y-5">
      <h1 className="text-2xl font-semibold">Recuperar senha</h1>
      {sent ? <div role="status" className="space-y-3 text-sm">
        <p>Se este e-mail estiver cadastrado, você receberá um link para criar uma nova senha.</p>
        <p className="text-muted-foreground">Confira também a caixa de spam. O link é pessoal e tem validade limitada.</p>
      </div> : <>
        <p className="text-sm text-muted-foreground">Informe o e-mail da sua conta. Enviaremos um link seguro para você criar uma nova senha.</p>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="recovery-email">E-mail</Label><Input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Solicitando…" : "Enviar link de recuperação"}</Button>
        </form>
      </>}
      <Link to="/auth" className="block text-center text-sm text-primary underline underline-offset-4">Voltar para entrar</Link>
    </section>
  </main>;
}