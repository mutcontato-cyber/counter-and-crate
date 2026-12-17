import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { BrandLogo } from "@/components/app/BrandLogo";
import { PhoneShot, Shot } from "@/components/landing/Shot";
import { AUDIENCE, BENEFITS, COMPARE, FAQ, FEATURES, MORE, NAV, PROBLEMS, STEPS, TOUR, shots, type Feature } from "@/components/landing/content";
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
        <HowItWorks />
        <Features />
        <Tour />
        <Benefits />
        <Audience />
        <Compare />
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
    <section id="topo" className="scroll-mt-16 overflow-hidden">
      <div className={cn(wrap, "pb-16 pt-14 sm:pt-20 lg:pb-24")}>
        <p className={kicker}>Sistema de gestão e frente de caixa</p>
        <h1 className="mt-4 max-w-4xl text-4xl font-semibold leading-[1.08] sm:text-5xl lg:text-6xl">
          O caixa, o estoque e as contas da sua loja no mesmo lugar.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          O MutPDV é o sistema para mercados, lojas e prestadores de serviço venderem no balcão, controlarem o estoque e
          saberem quanto sobra em cada produto. E nada sensível acontece sem a aprovação do dono.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Button asChild size="lg" className="h-12 px-7 text-base font-semibold">
            <Link to="/auth">
              Criar minha conta <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 px-7 text-base hover:bg-muted hover:text-foreground">
            <a href="#funcionalidades">Ver funcionalidades</a>
          </Button>
        </div>
        <ul className="mt-8 flex flex-col gap-x-8 gap-y-2 text-sm text-muted-foreground sm:flex-row sm:flex-wrap">
          {["Funciona no computador, no tablet e no celular", "Acesso por e-mail, telefone ou Google", "Perfis prontos para mais de 35 tipos de negócio"].map((t) => (
            <li key={t} className="flex items-center gap-2">
              <Check className="size-4 shrink-0 text-success" aria-hidden /> {t}
            </li>
          ))}
        </ul>

        <div className="relative mt-14 lg:mt-16">
          <Shot
            eager
            src={shots.painel}
            alt="Painel do MutPDV com vendas de hoje, gráfico de vendas dos últimos sete dias, produtos com estoque baixo e movimentações recentes"
            className="lg:mr-28"
          />
          <PhoneShot
            src={shots.mAutorizacoes}
            alt="Pedido de desconto aguardando aprovação na tela do celular"
            className="absolute -bottom-10 right-0 hidden w-52 lg:block"
          />
          <p className="mt-4 text-sm text-muted-foreground lg:mt-14">
            Telas reais do sistema, com os dados de uma loja de demonstração.
          </p>
        </div>
      </div>
    </section>
  );
}

function Problems() {
  return (
    <section className="border-y border-border bg-card">
      <div className={cn(wrap, "grid gap-12 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20 lg:py-28")}>
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className={kicker}>O dia a dia de quem tem comércio</p>
          <h2 className={h2}>Você reconhece alguma destas situações?</h2>
          <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
            São problemas comuns em lojas que trabalham com caderno, planilha ou sistemas que não conversam entre si. O
            MutPDV foi feito para resolver cada um deles.
          </p>
        </div>
        <ol className="divide-y divide-border border-y border-border">
          {PROBLEMS.map((p, i) => (
            <li key={p.pain} className="grid gap-x-6 gap-y-2 py-7 sm:grid-cols-[2.5rem_minmax(0,1fr)]">
              <span className="tabular text-sm text-muted-foreground" aria-hidden>
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0">
                <h3 className="text-lg font-semibold">{p.pain}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{p.fix}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="como-funciona" className="scroll-mt-16">
      <div className={cn(wrap, "py-20 lg:py-28")}>
        <p className={kicker}>Como funciona</p>
        <h2 className={h2}>Do cadastro à primeira venda em quatro passos</h2>
        <div className="mt-14 grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
          <ol className="space-y-9">
            {STEPS.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-5">
                <span className="flex size-12 items-center justify-center rounded-full bg-primary font-display text-lg font-semibold text-primary-foreground" aria-hidden>
                  {i + 1}
                </span>
                <div className="min-w-0 pt-1">
                  <h3 className="text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2 leading-relaxed text-muted-foreground">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-5">
            <Shot src={shots.pdv} alt="Tela de venda com produtos lançados e total da compra" caption="Passo 3: o operador abre o caixa e lança os produtos." />
            <PhoneShot src={shots.mPainel} alt="Painel do MutPDV aberto no celular" className="mb-8 hidden w-36 sm:block" />
          </div>
        </div>
      </div>
    </section>
  );
}

function FeatureRow({ f, flip }: { f: Feature; flip: boolean }) {
  return (
    <article id={f.id} className="grid scroll-mt-24 items-center gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <div className={cn("min-w-0", flip && "lg:order-2")}>
        <p className={kicker}>{f.kicker}</p>
        <h3 className="mt-3 text-2xl font-semibold leading-snug sm:text-3xl">{f.title}</h3>
        <p className="mt-4 leading-relaxed text-muted-foreground">{f.lead}</p>
        <dl className="mt-6 space-y-4 border-t border-border pt-6 text-[0.95rem] leading-relaxed">
          {[
            ["Na prática", f.practice],
            ["O que resolve", f.solves],
            ["O que você ganha", f.gain],
          ].map(([label, text]) => (
            <div key={label} className="grid gap-x-5 gap-y-1 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
              <dt className="font-semibold">{label}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
      <Shot src={f.img} alt={f.alt} caption={f.caption} className={cn(flip && "lg:order-1")} />
    </article>
  );
}

function Features() {
  return (
    <section id="funcionalidades" className="scroll-mt-16 border-t border-border bg-card">
      <div className={cn(wrap, "py-20 lg:py-28")}>
        <p className={kicker}>Funcionalidades</p>
        <h2 className={h2}>Tudo o que o sistema faz, tela por tela</h2>
        <p className="mt-5 max-w-2xl leading-relaxed text-muted-foreground">
          Cada recurso abaixo já está disponível. Para cada um, mostramos a tela real, como funciona no dia a dia, que
          problema resolve e o que a loja ganha com ele.
        </p>
        <div className="mt-16 space-y-20 lg:space-y-28">
          {FEATURES.map((f, i) => (
            <FeatureRow key={f.id} f={f} flip={i % 2 === 1} />
          ))}
        </div>

        <div className="mt-24 border-t border-border pt-14">
          <h3 className="text-2xl font-semibold">Também faz parte do sistema</h3>
          <dl className="mt-8 grid gap-x-12 gap-y-9 md:grid-cols-2">
            {MORE.map((m) => (
              <div key={m.title} className="border-l-2 border-primary pl-5">
                <dt className="font-display font-semibold">{m.title}</dt>
                <dd className="mt-2 leading-relaxed text-muted-foreground">{m.text}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-12">
            <Button asChild size="lg" className="h-12 px-7 text-base font-semibold">
              <Link to="/auth">
                Criar minha conta <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Tour() {
  return (
    <section id="por-dentro" className="scroll-mt-16 bg-sidebar text-sidebar-foreground">
      <div className={cn(wrap, "py-20 lg:py-28")}>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Por dentro</p>
        <h2 className={h2}>Conheça o sistema antes de entrar</h2>
        <p className="mt-5 max-w-2xl leading-relaxed text-sidebar-foreground/70">
          Estas são capturas das telas como elas são, sem montagem. Os nomes, produtos e valores são de uma loja de
          demonstração.
        </p>
        <figure className="mt-12">
          <div className="overflow-hidden rounded-xl border border-sidebar-border">
            <img src={shots.painel} alt="Painel com indicadores do dia, gráfico de vendas e estoque baixo" width={1920} height={1200} loading="lazy" decoding="async" className="block h-auto w-full" />
          </div>
          <figcaption className="mt-3 text-sm text-sidebar-foreground/70">
            Painel do proprietário: vendas de hoje, estoque abaixo do mínimo, autorizações pendentes e caixas abertos.
          </figcaption>
        </figure>
        <div className="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-2">
          {TOUR.map((t) => (
            <figure key={t.img} className="min-w-0">
              <div className="overflow-hidden rounded-xl border border-sidebar-border">
                <img src={t.img} alt={t.alt} width={1920} height={1200} loading="lazy" decoding="async" className="block h-auto w-full" />
              </div>
              <figcaption className="mt-3 text-sm text-sidebar-foreground/70">{t.caption}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function Benefits() {
  return (
    <section className="scroll-mt-16">
      <div className={cn(wrap, "py-20 lg:py-28")}>
        <p className={kicker}>Vantagens</p>
        <h2 className={h2}>O que muda na rotina da loja</h2>
        <div className="mt-14 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map((b, i) => (
            <div key={b.title} className="border-t-2 border-foreground pt-5">
              <span className="tabular text-sm text-muted-foreground" aria-hidden>
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-2 text-xl font-semibold">{b.title}</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">{b.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Audience() {
  return (
    <section id="para-quem" className="scroll-mt-16 border-y border-border bg-card">
      <div className={cn(wrap, "py-20 lg:py-28")}>
        <p className={kicker}>Para quem é</p>
        <h2 className={h2}>Um sistema que se ajusta ao seu tipo de negócio</h2>
        <p className="mt-5 max-w-2xl leading-relaxed text-muted-foreground">
          No cadastro você escolhe o seu ramo. O sistema liga os recursos que fazem sentido, como venda por peso para
          hortifruti ou agenda para clínicas, e você pode mudar isso depois nas configurações.
        </p>
        <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-border">
          {AUDIENCE.map((a) => (
            <div key={a.title} className="md:px-8 md:first:pl-0 md:last:pr-0">
              <h3 className="text-xl font-semibold">{a.title}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{a.text}</p>
              <ul className="mt-5 space-y-2.5 text-[0.95rem]">
                {a.items.map((it) => (
                  <li key={it} className="flex gap-2.5">
                    <Check className="mt-1 size-4 shrink-0 text-success" aria-hidden /> {it}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-10 text-sm text-muted-foreground">
          Não achou o seu ramo? Existe a opção de perfil personalizado, em que você escolhe quais recursos usar.
        </p>
      </div>
    </section>
  );
}

function Compare() {
  return (
    <section className="scroll-mt-16">
      <div className={cn(wrap, "py-20 lg:py-28")}>
        <p className={kicker}>Diferenciais</p>
        <h2 className={h2}>Caderno e planilhas soltas, ou tudo conectado</h2>
        <div className="mt-12 overflow-hidden rounded-xl border border-border">
          <div className="hidden grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)] bg-muted text-sm font-semibold md:grid">
            <div className="px-6 py-4">Assunto</div>
            <div className="px-6 py-4">Controle manual ou ferramentas separadas</div>
            <div className="bg-primary px-6 py-4 text-primary-foreground">Com o MutPDV</div>
          </div>
          {COMPARE.map((c) => (
            <div key={c.topic} className="grid border-t border-border first:border-t-0 md:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)] md:first:border-t">
              <div className="px-6 pt-5 font-display font-semibold md:py-5">{c.topic}</div>
              <div className="flex gap-2.5 px-6 pt-2 text-muted-foreground md:py-5">
                <Minus className="mt-1 size-4 shrink-0" aria-hidden />
                <span><span className="sr-only">Sem o sistema: </span>{c.before}</span>
              </div>
              <div className="flex gap-2.5 px-6 pb-5 pt-2 md:bg-secondary/50 md:py-5">
                <Check className="mt-1 size-4 shrink-0 text-success" aria-hidden />
                <span><span className="sr-only">Com o MutPDV: </span>{c.after}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Questions() {
  return (
    <section id="duvidas" className="scroll-mt-16 border-t border-border bg-card">
      <div className={cn(wrap, "grid gap-10 py-20 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-20 lg:py-28")}>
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
      <div className={cn(wrap, "py-20 text-center lg:py-28")}>
        <h2 className="mx-auto max-w-3xl text-3xl font-semibold leading-tight sm:text-5xl">
          Tenha o controle da sua loja, dentro e fora dela.
        </h2>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-sidebar-foreground/70">
          Cadastre a empresa, lance os produtos e abra o primeiro caixa hoje. Você acompanha as vendas e aprova o que
          importa pelo celular.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg" className="h-13 px-9 text-base font-semibold">
            <Link to="/auth">
              Criar minha conta <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="ghost" className="h-13 px-7 text-base text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground">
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
