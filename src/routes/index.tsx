import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { BrandLogo } from "@/components/app/BrandLogo";
import { Shot } from "@/components/landing/Shot";
import { AUDIENCE, FAQ, FEATURES, MORE, NAV, PROBLEMS, STEPS, shots, type Feature } from "@/components/landing/content";
import { cn } from "@/lib/utils";

const TITLE = "MutPDV — Sistema de caixa, estoque e gestão para o comércio";
const DESCRIPTION =
  "Frente de caixa, estoque com histórico, fiado, lucro por produto e autorizações do dono pelo celular. Para mercados, lojas e prestadores de serviço.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "SoftwareApplication", name: "MutPDV", applicationCategory: "BusinessApplication", operatingSystem: "Web", description: DESCRIPTION, inLanguage: "pt-BR" },
            { "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
          ],
        }),
      },
    ],
  }),
  component: Landing,
});

const wrap = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const kicker = "text-xs font-semibold uppercase tracking-[0.16em] text-accent";
const h2 = "mt-3 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl";

function Cta({ label = "Criar minha conta", className }: { label?: string; className?: string }) {
  return (
    <Button asChild size="lg" className={cn("h-12 px-7 text-base font-semibold", className)}>
      <Link to="/auth">
        {label} <ArrowRight />
      </Link>
    </Button>
  );
}

function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2">
        Ir para o conteúdo
      </a>
      <Header />
      <main id="conteudo">
        <Hero />
        <Problems />
        <Features />
        <HowItWorks />
        <Audience />
        <Questions />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
      <div className={cn(wrap, "flex h-16 items-center justify-between gap-4")}>
        <a href="#topo" aria-label="MutPDV, voltar ao início" className="shrink-0">
          <BrandLogo height={30} />
        </a>
        <nav aria-label="Seções da página" className="hidden items-center gap-7 text-sm font-medium text-muted-foreground lg:flex">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="transition-colors hover:text-foreground">
              {n.label}
            </a>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <Button asChild variant="ghost" className="hover:bg-muted hover:text-foreground">
            <Link to="/auth">Entrar</Link>
          </Button>
          <Button asChild>
            <Link to="/auth">Criar conta</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section id="topo" className="scroll-mt-16">
      <div className={cn(wrap, "pb-16 pt-12 sm:pt-16 lg:pb-20")}>
        <p className={kicker}>Sistema de gestão e frente de caixa</p>
        <h1 className="mt-4 max-w-4xl text-4xl font-semibold leading-[1.08] sm:text-5xl lg:text-6xl">
          O caixa, o estoque e as contas da sua loja no mesmo lugar.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Para mercados, lojas e prestadores de serviço venderem no balcão, controlarem o estoque e saberem quanto sobra
          em cada produto, com a aprovação do dono no que é sensível.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Cta />
          <Button asChild size="lg" variant="outline" className="h-12 px-7 text-base hover:bg-muted hover:text-foreground">
            <a href="#funcionalidades">Ver funcionalidades</a>
          </Button>
        </div>
        <Shot
          eager
          src={shots.painel}
          alt="Painel do MutPDV com vendas de hoje, gráfico dos últimos sete dias, produtos com estoque baixo e movimentações recentes"
          className="mt-12"
        />
        <p className="mt-3 text-sm text-muted-foreground">Telas reais do sistema, com os dados de uma loja de demonstração.</p>
      </div>
    </section>
  );
}

function Problems() {
  return (
    <section className="border-y border-border bg-card">
      <div className={cn(wrap, "py-16 lg:py-20")}>
        <p className={kicker}>O dia a dia de quem tem comércio</p>
        <h2 className={h2}>Problemas comuns, resolvidos no mesmo sistema</h2>
        <dl className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {PROBLEMS.map((p) => (
            <div key={p.pain} className="border-t-2 border-foreground pt-4">
              <dt className="font-display text-lg font-semibold leading-snug">{p.pain}</dt>
              <dd className="mt-2 leading-relaxed text-muted-foreground">{p.fix}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function FeatureRow({ f, flip }: { f: Feature; flip: boolean }) {
  return (
    <article id={f.id} className="grid scroll-mt-24 items-center gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <div className={cn("min-w-0", flip && "lg:order-2")}>
        <p className={kicker}>{f.kicker}</p>
        <h3 className="mt-3 text-2xl font-semibold leading-snug sm:text-3xl">{f.title}</h3>
        <p className="mt-4 leading-relaxed text-muted-foreground">{f.lead}</p>
        <ul className="mt-5 space-y-2.5 text-[0.95rem]">
          {f.points.map((pt) => (
            <li key={pt} className="flex gap-2.5">
              <Check className="mt-1 size-4 shrink-0 text-success" aria-hidden /> {pt}
            </li>
          ))}
        </ul>
        <Cta label="Começar agora" className="mt-7" />
      </div>
      <Shot src={f.img} alt={f.alt} className={cn(flip && "lg:order-1")} />
    </article>
  );
}

function Features() {
  return (
    <section id="funcionalidades" className="scroll-mt-16">
      <div className={cn(wrap, "py-16 lg:py-24")}>
        <p className={kicker}>Funcionalidades</p>
        <h2 className={h2}>O que você encontra no sistema</h2>
        <div className="mt-12 space-y-16 lg:space-y-24">
          {FEATURES.map((f, i) => (
            <FeatureRow key={f.id} f={f} flip={i % 2 === 1} />
          ))}
        </div>
        <div className="mt-16 border-t border-border pt-12 lg:mt-24">
          <h3 className="text-2xl font-semibold">E também</h3>
          <dl className="mt-8 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {MORE.map((m) => (
              <div key={m.title} className="border-l-2 border-primary pl-4">
                <dt className="font-display font-semibold">{m.title}</dt>
                <dd className="mt-1 text-[0.95rem] leading-relaxed text-muted-foreground">{m.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="como-funciona" className="scroll-mt-16 bg-sidebar text-sidebar-foreground">
      <div className={cn(wrap, "py-16 lg:py-20")}>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Como funciona</p>
        <h2 className={h2}>Do cadastro à primeira venda em quatro passos</h2>
        <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="flex size-10 items-center justify-center rounded-full bg-primary font-display font-semibold text-primary-foreground" aria-hidden>
                {i + 1}
              </span>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-1.5 leading-relaxed text-sidebar-foreground/70">{s.text}</p>
            </li>
          ))}
        </ol>
        <Cta className="mt-10" />
      </div>
    </section>
  );
}

function Audience() {
  return (
    <section id="para-quem" className="scroll-mt-16 border-b border-border">
      <div className={cn(wrap, "py-16 lg:py-20")}>
        <p className={kicker}>Para quem é</p>
        <h2 className={h2}>Ajustado ao seu tipo de negócio</h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">
          No cadastro você escolhe o seu ramo entre mais de 35 opções, e o sistema liga os recursos que fazem sentido
          para ele.
        </p>
        <div className="mt-10 grid gap-8 md:grid-cols-3 md:gap-0 md:divide-x md:divide-border">
          {AUDIENCE.map((a) => (
            <div key={a.title} className="md:px-8 md:first:pl-0 md:last:pr-0">
              <h3 className="text-xl font-semibold">{a.title}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{a.text}</p>
            </div>
          ))}
        </div>
        <Cta label="Cadastrar minha empresa" className="mt-10" />
      </div>
    </section>
  );
}

function Questions() {
  return (
    <section id="duvidas" className="scroll-mt-16 bg-card">
      <div className={cn(wrap, "grid gap-8 py-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16 lg:py-20")}>
        <div>
          <p className={kicker}>Perguntas frequentes</p>
          <h2 className={h2}>Dúvidas antes de começar</h2>
        </div>
        <Accordion type="single" collapsible className="w-full">
          {FAQ.map((f) => (
            <AccordionItem key={f.q} value={f.q}>
              <AccordionTrigger className="py-5 text-left text-base font-semibold">{f.q}</AccordionTrigger>
              <AccordionContent className="pb-6 text-[0.95rem] leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="bg-sidebar text-sidebar-foreground">
      <div className={cn(wrap, "py-16 text-center lg:py-24")}>
        <h2 className="mx-auto max-w-3xl text-3xl font-semibold leading-tight sm:text-5xl">
          Tenha o controle da sua loja, dentro e fora dela.
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-sidebar-foreground/70">
          Cadastre a empresa, lance os produtos e abra o primeiro caixa hoje.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Cta className="px-9" />
          <Button asChild size="lg" variant="ghost" className="h-12 px-7 text-base text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground">
            <Link to="/auth">Já tenho conta</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className={cn(wrap, "flex flex-col gap-8 py-10 md:flex-row md:items-center md:justify-between")}>
        <BrandLogo surface="dark" height={30} />
        <nav aria-label="Rodapé" className="flex flex-wrap gap-x-7 gap-y-3 text-sm text-sidebar-foreground/70">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="transition-colors hover:text-sidebar-foreground">
              {n.label}
            </a>
          ))}
          <Link to="/auth" className="transition-colors hover:text-sidebar-foreground">Entrar</Link>
          <Link to="/acesso-cliente" search={{ convite: "" }} className="transition-colors hover:text-sidebar-foreground">Área do cliente</Link>
        </nav>
        <p className="text-sm text-sidebar-foreground/60">© MutPDV</p>
      </div>
    </footer>
  );
}
