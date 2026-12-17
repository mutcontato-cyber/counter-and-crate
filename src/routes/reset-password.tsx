import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { validateRecoveryPassword } from "@/lib/password-recovery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Nova senha — MutPDV" },
    { name: "description", content: "Defina uma nova senha para sua conta MutPDV." },
    { property: "og:title", content: "Nova senha — MutPDV" },
    { property: "og:description", content: "Defina uma nova senha para sua conta MutPDV." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPasswordPage,
});

// O código do e-mail vale uma única vez: guardamos a verificação em andamento
// para que uma segunda montagem da tela não tente usá-lo de novo.
const verifications = new Map<string, Promise<boolean>>();
function verifyOnce(tokenHash: string): Promise<boolean> {
  let pending = verifications.get(tokenHash);
  if (!pending) {
    pending = supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" }).then(({ error }) => !error, () => false);
    verifications.set(tokenHash, pending);
  }
  return pending;
}

function ResetPasswordPage() {
  const queryClient = useQueryClient();
  const { data: recovery } = useQuery({ queryKey: ["auth", "password-recovery"], queryFn: () => false, enabled: false, initialData: false });
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    // The URL alone never authorizes recovery: PASSWORD_RECOVERY is emitted
    // by Auth after it validates the link and is captured by the root listener.
    if (hash.has("error")) setError("Este link é inválido ou expirou. Solicite um novo link.");
    let active = true;
    const query = new URLSearchParams(window.location.search);
    const tokenHash = query.get("token_hash");
    const check = tokenHash && query.get("type") === "recovery"
      ? verifyOnce(tokenHash).then((ok) => {
          window.history.replaceState(null, "", window.location.pathname);
          if (!ok && active) setError("Este link é inválido, já foi usado ou expirou. Solicite um novo link.");
        })
      : supabase.auth.getSession().then(() => undefined);
    void check.catch(() => undefined).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const validation = validateRecoveryPassword(password, confirmation);
    if (validation) { setError(validation); return; }
    if (!recovery) { setError("Solicite um novo link de recuperação."); return; }
    setBusy(true);
    try {
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user) { setError("Este link é inválido ou expirou. Solicite um novo link."); return; }
      const { error: failure } = await supabase.auth.updateUser({ password });
      if (failure) { setError("Não foi possível alterar a senha. Use uma senha diferente com pelo menos 8 caracteres ou solicite um novo link."); return; }
      setDone(true); setPassword(""); setConfirmation("");
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
    } catch {
      setError("Não foi possível conectar ao serviço de contas. Tente novamente.");
    } finally { setBusy(false); }
  }

  return <main className="flex min-h-screen items-center justify-center bg-background p-6">
    <section className="w-full max-w-sm rounded-xl border bg-card p-6 space-y-5">
      <h1 className="text-2xl font-semibold">Criar nova senha</h1>
      {done ? <><p role="status" className="text-sm">Senha alterada. Entre novamente com sua nova senha.</p><Link to="/auth" className="block text-center text-primary underline underline-offset-4">Voltar para entrar</Link></>
        : checking ? <p role="status" className="text-sm text-muted-foreground">Verificando seu link…</p>
        : recovery ? <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-muted-foreground">Use pelo menos 8 caracteres. Você não precisa informar a senha antiga.</p>
          <div className="space-y-1.5"><Label htmlFor="new-password">Nova senha</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="confirm-password">Confirmar nova senha</Label><Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={e => setConfirmation(e.target.value)} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Salvando…" : "Salvar nova senha"}</Button>
        </form> : <><p role="alert" className="text-sm">{error || "Abra o link recebido por e-mail para alterar sua senha. Se o link expirou, solicite outro."}</p><Link to="/forgot-password" className="block text-center text-primary underline underline-offset-4">Solicitar novo link</Link></>}
    </section>
  </main>;
}