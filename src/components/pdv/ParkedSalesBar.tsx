import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PauseCircle, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { brl, errMsg } from "@/lib/format";
import { listParkedSales, parkSale, restoreParkedSale } from "@/lib/customer-standby.functions";
import { Button } from "@/components/ui/button";

/** Vendas em espera (standby) e alternância entre atendimentos do caixa. */
export function ParkedSalesBar({
  company,
  sessionId,
  hasItems,
  disabled,
  onRestored,
}: {
  company: string;
  sessionId: string;
  hasItems: boolean;
  disabled: boolean;
  onRestored?: (resolvedCustomerId: string | null) => void;
}) {
  const qc = useQueryClient();
  const parked = useQuery({
    queryKey: ["parked-sales", company, sessionId],
    queryFn: () => listParkedSales({ data: { companyId: company, sessionId } }),
    refetchInterval: 10000,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["parked-sales", company] });
    qc.invalidateQueries({ queryKey: ["pdv", company] });
    qc.invalidateQueries({ queryKey: ["commercial", company] });
  };
  const park = useMutation({
    mutationFn: () => parkSale({ data: { companyId: company, sessionId } }),
    onSuccess: () => {
      refresh();
      toast.success("Venda em espera. Caixa livre para outro atendimento");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const restore = useMutation({
    mutationFn: (parkedId: string) =>
      restoreParkedSale({ data: { companyId: company, sessionId, parkedId } }),
    onSuccess: (result) => {
      refresh();
      onRestored?.(result.resolvedCustomerId);
      toast.success("Venda retomada");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const list = parked.data?.parked ?? [];
  if (!list.length && !hasItems) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
      <span className="text-sm font-semibold">Atendimentos:</span>
      <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold">
        Atual{hasItems ? "" : " (vazio)"}
      </span>
      {list.map((p) => (
        <Button
          key={p.id}
          variant="outline"
          size="sm"
          disabled={disabled || restore.isPending}
          onClick={() => restore.mutate(p.id)}
          title={p.label}
        >
          <PlayCircle className="size-4" />
          {p.needsCustomer
            ? `⏳ ${p.customerName || "Fiado"} aguardando cadastro · ${brl(p.total)}`
            : p.resolvedCustomerId
              ? `✅ Cliente cadastrado · ${brl(p.total)}`
              : `${p.label} · ${p.itemsCount} itens · ${brl(p.total)}`}
        </Button>
      ))}
      {hasItems && (
        <Button
          variant="secondary"
          size="sm"
          className="ml-auto"
          disabled={disabled || park.isPending}
          onClick={() => park.mutate()}
        >
          <PauseCircle className="size-4" /> Deixar em espera / nova venda
        </Button>
      )}
    </div>
  );
}
