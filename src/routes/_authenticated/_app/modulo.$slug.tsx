import { createFileRoute, Link } from "@tanstack/react-router";
import { Construction } from "lucide-react";
import { MODULES } from "@/components/app/modules";
import { Panel } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/_app/modulo/$slug")({
  head: () => ({ meta: [{ title: "Módulo em desenvolvimento — Gôndola" }, { name: "description", content: "Este módulo ainda não está disponível." }, { property: "og:title", content: "Módulo em desenvolvimento — Gôndola" }, { property: "og:description", content: "Este módulo ainda não está disponível." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Modulo,
});

const STAGES: Record<number, string> = {
  2: "Etapa 2 — Operação (compras, recebimento, perdas)",
  3: "Etapa 3 — Gestão (financeiro, precificação, BI, metas, DRE)",
  4: "Etapa 4 — Integrações (NF-e, NFC-e, DF-e, TEF, Pix, conciliação)",
  5: "Etapa 5 — Inteligência e expansão (IA, fidelização, sugestões)",
};

function Modulo() {
  const { slug } = Route.useParams();
  const m = MODULES.find((x) => x.slug === slug);
  return (
    <Panel className="mx-auto mt-10 max-w-lg text-center">
      <Construction className="mx-auto size-10 text-warning" />
      <h1 className="mt-4 text-2xl font-semibold">{m?.label ?? "Módulo"}</h1>
      <p className="mt-2 text-muted-foreground">Ainda não implementado. Previsto para a {m?.stage ? STAGES[m.stage] : "próxima etapa"}.</p>
      <p className="mt-2 text-xs text-muted-foreground">Nenhum dado é simulado nesta tela.</p>
      <Button asChild className="mt-6" variant="outline"><Link to="/painel">Voltar ao dashboard</Link></Button>
    </Panel>
  );
}
