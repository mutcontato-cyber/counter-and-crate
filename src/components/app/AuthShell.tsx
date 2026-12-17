import type { LucideIcon } from "lucide-react";
import { BrandLogo } from "./BrandLogo";

export type AuthShellNote = {
  icon: LucideIcon;
  text: string;
};

/**
 * Moldura das telas públicas de acesso (recuperar senha, nova senha):
 * painel escuro com a logotipo e avisos práticos à esquerda, cartão com o
 * formulário à direita. No celular, só o cartão, com a logotipo no topo.
 */
export function AuthShell({
  headline,
  description,
  notes,
  children,
}: {
  headline: React.ReactNode;
  description: string;
  notes: AuthShellNote[];
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="relative hidden bg-hero p-12 text-hero-foreground md:flex md:flex-col md:justify-between">
        <BrandLogo surface="dark" height={46} className="relative self-start" />
        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <h2 className="font-display text-4xl leading-tight">{headline}</h2>
            <p className="text-sm leading-relaxed text-hero-muted">{description}</p>
          </div>
          <ul className="space-y-4">
            {notes.map(({ icon: Icon, text }) => (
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
          <a
            href="mailto:contato@mutpdv.com.br"
            className="text-hero-foreground underline underline-offset-4"
          >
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
