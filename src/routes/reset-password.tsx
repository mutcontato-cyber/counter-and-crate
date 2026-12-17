import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clock,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  MIN_PASSWORD_LABEL,
  generateStrongPassword,
  passwordStrength,
  validateRecoveryPassword,
} from "@/lib/password-recovery";
import { BrandLogo } from "@/components/app/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nova senha — MutPDV" },
      { name: "description", content: "Defina uma nova senha para sua conta MutPDV." },
      { property: "og:title", content: "Nova senha — MutPDV" },
      { property: "og:description", content: "Defina uma nova senha para sua conta MutPDV." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

// O código do e-mail vale uma única vez: guardamos a verificação em andamento
// para que uma segunda montagem da tela não tente usá-lo de novo.
const verifications = new Map<string, Promise<boolean>>();
function verifyOnce(tokenHash: string): Promise<boolean> {
  let pending = verifications.get(tokenHash);
  if (!pending) {
    pending = supabase.auth
      .verifyOtp({ token_hash: tokenHash, type: "recovery" })
      .then(({ error }) => !error, () => false);
    verifications.set(tokenHash, pending);
  }
  return pending;
}

const SECURITY_NOTES = [
  { icon: Link2, text: "O link do e-mail vale uma única vez" },
  { icon: Clock, text: "Ele expira em pouco tempo; se vencer, peça outro" },
  { icon: ShieldCheck, text: "Nunca pedimos sua senha por e-mail, telefone ou mensagem" },
];

const STRENGTH_COLORS = [
  "bg-destructive",
  "bg-destructive",
  "bg-orange-500",
  "bg-amber-500",
  "bg-lime-600",
  "bg-green-600",
  "bg-green-600",
];

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="relative hidden bg-hero p-12 text-hero-foreground md:flex md:flex-col md:justify-between">
        <BrandLogo surface="dark" height={46} className="relative self-start" />
        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <h2 className="font-display text-4xl leading-tight">
              Uma senha nova para voltar ao <span className="text-primary">caixa</span>.
            </h2>
            <p className="text-sm leading-relaxed text-hero-muted">
              Escolha uma senha que só você saiba. Ela protege o caixa, o estoque e as contas da
              sua loja.
            </p>
          </div>
          <ul className="space-y-4">
            {SECURITY_NOTES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-hero-muted">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-hero-border bg-hero-surface text-primary">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-hero-muted">
          Precisa de ajuda? Escreva para{" "}
          <a href="mailto:contato@mutpdv.com.br" className="text-hero-foreground underline underline-offset-4">
            contato@mutpdv.com.br
          </a>
        </p>
      </div>

      <div className="flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-card sm:p-8">
          <BrandLogo height={30} className="mb-6 md:hidden" />
          {children}
        </div>
      </div>
    </div>
  );
}

function StrengthMeter({ password }: { password: string }) {
  const strength = passwordStrength(password);
  const criteria = [
    { ok: strength.criteria.minLength, text: "Pelo menos 8 caracteres" },
    { ok: strength.criteria.longLength, text: "12 caracteres ou mais" },
    { ok: strength.criteria.mixedCase, text: "Letras maiúsculas e minúsculas" },
    { ok: strength.criteria.digit, text: "Pelo menos um número" },
    { ok: strength.criteria.symbol, text: "Pelo menos um símbolo (! @ # $)" },
  ];
  return (
    <div className="space-y-2.5" aria-live="polite">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">
          Força da senha
          {password && (
            <>
              {": "}
              <strong className="font-semibold text-foreground">{strength.label}</strong>
            </>
          )}
        </span>
        <span className="text-muted-foreground">
          Mínimo aceito: <strong className="font-semibold text-foreground">{MIN_PASSWORD_LABEL}</strong>
        </span>
      </div>
      <div
        className="flex gap-1.5"
        role="meter"
        aria-label={password ? `Força da senha: ${strength.label}` : "Força da senha"}
        aria-valuemin={0}
        aria-valuemax={6}
        aria-valuenow={strength.score}
      >
        {[1, 2, 3, 4, 5, 6].map((step) => (
          <span
            key={step}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors",
              password && step <= strength.score ? STRENGTH_COLORS[strength.score] : "bg-border",
            )}
          />
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-1 pt-0.5 text-xs min-[420px]:grid-cols-2">
        {criteria.map(({ ok, text }) => (
          <li
            key={text}
            className={cn("flex items-center gap-1.5", ok ? "text-green-700" : "text-muted-foreground")}
          >
            <Check className={cn("size-3.5 shrink-0", !ok && "opacity-30")} />
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  visible,
  onToggleVisible,
  autoFocus = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggleVisible: () => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete="new-password"
          minLength={8}
          required
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 rounded-xl pr-11"
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        >
          {visible ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
        </button>
      </div>
    </div>
  );
}

function ResetPasswordPage() {
  const queryClient = useQueryClient();
  const { data: recovery } = useQuery({
    queryKey: ["auth", "password-recovery"],
    queryFn: () => false,
    enabled: false,
    initialData: false,
  });
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [copied, setCopied] = useState(false);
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
    const check =
      tokenHash && query.get("type") === "recovery"
        ? verifyOnce(tokenHash).then((ok) => {
            window.history.replaceState(null, "", window.location.pathname);
            if (!ok && active)
              setError("Este link é inválido, já foi usado ou expirou. Solicite um novo link.");
          })
        : supabase.auth.getSession().then(() => undefined);
    void check
      .catch(() => undefined)
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const strength = passwordStrength(password);
  const matches = confirmation.length > 0 && confirmation === password;
  const canSubmit = strength.acceptable && matches && !busy;

  function generate() {
    const generatedPassword = generateStrongPassword();
    setPassword(generatedPassword);
    setConfirmation(generatedPassword);
    setShowPassword(true);
    setShowConfirmation(true);
    setGenerated(true);
    setCopied(false);
    setError("");
  }

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const validation = validateRecoveryPassword(password, confirmation);
    if (validation) {
      setError(validation);
      return;
    }
    if (!recovery) {
      setError("Solicite um novo link de recuperação.");
      return;
    }
    setBusy(true);
    try {
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user) {
        setError("Este link é inválido ou expirou. Solicite um novo link.");
        return;
      }
      const { error: failure } = await supabase.auth.updateUser({ password });
      if (failure) {
        setError(
          "Não foi possível alterar a senha. Use uma senha diferente da atual, com nível pelo menos médio, ou solicite um novo link.",
        );
        return;
      }
      setDone(true);
      setPassword("");
      setConfirmation("");
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
    } catch {
      setError("Não foi possível conectar ao serviço de contas. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Shell>
        <div className="space-y-5 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-green-600/10 text-green-700">
            <Check className="size-6" />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold">Senha alterada</h1>
            <p role="status" className="text-sm text-muted-foreground">
              Sua nova senha já está valendo. Entre novamente para continuar.
            </p>
          </div>
          <Button asChild className="h-11 w-full rounded-xl text-base font-semibold">
            <Link to="/auth">Voltar para entrar</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  if (checking) {
    return (
      <Shell>
        <div className="space-y-4 py-6 text-center">
          <Loader2 className="mx-auto size-7 animate-spin text-muted-foreground" />
          <p role="status" className="text-sm text-muted-foreground">
            Verificando seu link…
          </p>
        </div>
      </Shell>
    );
  }

  if (!recovery) {
    return (
      <Shell>
        <div className="space-y-5">
          <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <KeyRound className="size-6" />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold">Link não válido</h1>
            <p role="alert" className="text-sm leading-relaxed text-muted-foreground">
              {error || "Abra o link recebido por e-mail para alterar sua senha. Se o link expirou, solicite outro."}
            </p>
          </div>
          <Button asChild className="h-11 w-full rounded-xl text-base font-semibold">
            <Link to="/forgot-password">Solicitar novo link</Link>
          </Button>
          <Link
            to="/auth"
            className="block text-center text-sm text-primary underline underline-offset-4"
          >
            Voltar para entrar
          </Link>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-2xl font-semibold">Criar nova senha</h1>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Você não precisa informar a senha antiga. O nível mínimo aceito é{" "}
        <strong className="font-semibold text-foreground">{MIN_PASSWORD_LABEL}</strong> — quanto
        mais longa e variada, melhor.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-5">
        <div className="space-y-3">
          <PasswordField
            id="new-password"
            label="Nova senha"
            value={password}
            onChange={(value) => {
              setPassword(value);
              setGenerated(false);
              setCopied(false);
            }}
            visible={showPassword}
            onToggleVisible={() => setShowPassword((v) => !v)}
            autoFocus
          />
          <StrengthMeter password={password} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" className="h-9 rounded-lg" onClick={generate}>
              <RefreshCw className="size-4" />
              Gerar senha forte
            </Button>
            {generated && password && (
              <Button type="button" variant="ghost" className="h-9 rounded-lg" onClick={copyPassword}>
                {copied ? <Check className="size-4 text-green-700" /> : <Copy className="size-4" />}
                {copied ? "Senha copiada" : "Copiar senha"}
              </Button>
            )}
          </div>
          {generated && (
            <p className="rounded-lg bg-secondary/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              Geramos uma senha forte e já preenchemos os dois campos. Guarde ela em um lugar
              seguro — depois de salvar, não conseguimos mostrá-la de novo.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <PasswordField
            id="confirm-password"
            label="Confirmar nova senha"
            value={confirmation}
            onChange={setConfirmation}
            visible={showConfirmation}
            onToggleVisible={() => setShowConfirmation((v) => !v)}
          />
          {confirmation.length > 0 && (
            <p
              className={cn(
                "flex items-center gap-1.5 text-xs",
                matches ? "text-green-700" : "text-destructive",
              )}
              aria-live="polite"
            >
              {matches ? (
                <>
                  <Check className="size-3.5" /> As senhas coincidem
                </>
              ) : (
                "As senhas ainda não coincidem"
              )}
            </p>
          )}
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
          disabled={!canSubmit}
        >
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Salvando…
            </>
          ) : (
            "Salvar nova senha"
          )}
        </Button>
        {!canSubmit && !busy && (
          <p className="text-center text-xs text-muted-foreground">
            {!strength.acceptable
              ? `Use uma senha de nível ${MIN_PASSWORD_LABEL} ou maior para continuar.`
              : "Confirme a senha igual nos dois campos para continuar."}
          </p>
        )}
      </form>

      <Link
        to="/auth"
        className="mt-5 block text-center text-sm text-primary underline underline-offset-4"
      >
        Voltar para entrar
      </Link>
    </Shell>
  );
}
