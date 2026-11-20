import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/hooks/use-company";
import { employeesQuery } from "@/lib/queries";
import { dt } from "@/lib/format";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/_app/auditoria")({
  head: () => ({ meta: [{ title: "Auditoria — Gôndola" }, { name: "description", content: "Histórico de ações no sistema." }, { property: "og:title", content: "Auditoria — Gôndola" }, { property: "og:description", content: "Histórico de ações no sistema." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Auditoria,
});

function Auditoria() {
  const ctx = useCompany();
  const emps = useQuery(employeesQuery(ctx.company_id));
  const [q, setQ] = useState("");
  const log = useQuery({
    queryKey: ["audit", ctx.company_id],
    queryFn: async () => (await supabase.from("audit_log").select("*").eq("company_id", ctx.company_id).order("created_at", { ascending: false }).limit(300)).data ?? [],
  });
  const name = (id: string | null) => emps.data?.find((e) => e.user_id === id)?.name ?? "Sistema";
  const rows = (log.data ?? []).filter((r) => !q || `${r.entity} ${r.action} ${name(r.user_id)}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHeader title="Auditoria e segurança" description="Registro permanente — não pode ser alterado nem apagado." />
      <Panel>
        <Input placeholder="Filtrar por usuário, ação ou tabela" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4 max-w-sm" />
        <div className="overflow-x-auto"><Table>
          <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Usuário</TableHead><TableHead>Ação</TableHead><TableHead>Registro</TableHead><TableHead>Detalhes</TableHead></TableRow></TableHeader>
          <TableBody>{rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="whitespace-nowrap text-xs">{dt(r.created_at)}</TableCell><TableCell>{name(r.user_id)}</TableCell>
              <TableCell>{r.action}</TableCell><TableCell className="text-xs">{r.entity}</TableCell>
              <TableCell className="max-w-md truncate font-mono text-xs text-muted-foreground" title={JSON.stringify(r.details)}>{JSON.stringify((r.details as { new?: unknown })?.new ?? r.details)}</TableCell>
            </TableRow>))}</TableBody>
        </Table></div>
      </Panel>
    </>
  );
}
