import { createFileRoute, Link } from "@tanstack/react-router";
import { ScanBarcode, ShieldCheck, Smartphone, Store } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Gôndola — Gestão inteligente para supermercados" },
      { name: "description", content: "PDV, estoque com histórico, inventário pelo celular e autorizações do proprietário em tempo real." },
      { property: "og:title", content: "Gôndola — Gestão inteligente para supermercados" },
      { property: "og:description", content: "Controle o supermercado inteiro de qualquer lugar pelo celular." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const features = [
  { icon: ScanBarcode, title: "Frente de caixa", text: "Leitor de código, venda por peso, sangria, suprimento e fechamento cego." },
  { icon: ShieldCheck, title: "Você autoriza", text: "Descontos, cancelamentos e ajustes só com a sua aprovação — no celular." },
  { icon: Smartphone, title: "Inventário no celular", text: "Contagem pela câmera, sem mostrar o estoque esperado ao funcionário." },
  { icon: Store, title: "Várias lojas", text: "Dados separados por loja, preparado para crescer." },
];

function Landing() {
  return (
    <div className="min-h-screen bg-hero text-primary-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2 font-display text-xl font-semibold">
          <img src="/favicon.png" alt="" width={32} height={32} className="rounded-lg" /> Gôndola
        </div>
        <Button asChild variant="accent"><Link to="/auth">Entrar</Link></Button>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-16">
        <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-accent">Para supermercados e atacarejos</p>
        <h1 className="max-w-3xl text-5xl font-semibold leading-[1.05] md:text-6xl">
          O supermercado inteiro, sob o seu controle.
        </h1>
        <p className="mt-6 max-w-xl text-lg opacity-80">
          Caixa, estoque, inventário e funcionários num só lugar. Nada sensível acontece sem a sua aprovação.
        </p>
        <div className="mt-10 flex gap-3">
          <Button asChild size="lg" variant="accent"><Link to="/auth">Começar agora</Link></Button>
        </div>
        <div className="mt-20 grid gap-4 md:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-5">
              <f.icon className="mb-3 size-6 text-accent" />
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm opacity-75">{f.text}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
