import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { companyQuery, useCompany } from "@/hooks/use-company";
import { CustomerHistory } from "@/components/pdv/CustomerHistory";
import { PageHeader } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/_app/clientes/$id")({
  beforeLoad: async ({ context }) => {
    const c = await context.queryClient.ensureQueryData(companyQuery);
    if (!(c.roles ?? []).some((r) => ["proprietario", "gerente_geral", "fiscal"].includes(r)))
      throw redirect({ to: "/painel" });
  },
  head: () => ({
    meta: [
      { title: "Cliente — MutPDV" },
      { name: "description", content: "Histórico completo do cliente." },
    ],
  }),
  component: ClientePage,
});

function ClientePage() {
  const ctx = useCompany();
  const { id } = Route.useParams();
  const customer = useQuery({
    queryKey: ["customer", ctx.company_id, id],
    queryFn: async () =>
      (
        await supabase
          .from("commercial_records")
          .select("id, name, created_at, details")
          .eq("company_id", ctx.company_id)
          .eq("kind", "customer")
          .eq("id", id)
          .maybeSingle()
      ).data,
  });
  return (
    <>
      <PageHeader
        title={customer.data?.name ?? "Cliente"}
        description="Histórico completo: compras, lucro, fiado e aniversário."
      />
      <Button variant="outline" size="sm" className="mb-4" asChild>
        <Link
          to="/pdv"
          search={{
            view: "cadastros",
            resource: "customer",
            page: 0,
            caixa: "",
            operator: "",
            action: "",
            status: "",
            from: "",
            to: "",
          }}
        >
          <ArrowLeft className="size-4" /> Voltar aos cadastros
        </Link>
      </Button>
      {customer.isPending ? (
        <p className="text-sm text-muted-foreground">Carregando cliente…</p>
      ) : customer.data ? (
        <CustomerHistory
          company={ctx.company_id}
          full
          customer={{
            id: customer.data.id,
            name: customer.data.name,
            created_at: customer.data.created_at,
            details: customer.data.details as Record<string, unknown>,
          }}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Cliente não encontrado nesta empresa.</p>
      )}
    </>
  );
}
