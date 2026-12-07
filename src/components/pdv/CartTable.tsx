import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brl, qty } from "@/lib/format";
import { lineTotal } from "@/lib/pdv";
import type { PdvItem } from "@/lib/pdv-model";
export function CartTable({
  items,
  disabled,
  onAction,
  catalogLabel="Produtos",
}: {
  items: PdvItem[];
  disabled: boolean;
  catalogLabel?: string;
  onAction?: (action: string, item: PdvItem) => void;
}) {
  return (
    <div className="min-h-64 overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted text-xs uppercase text-muted-foreground">
          <tr>
            <th className="p-3 text-left">Código / descrição</th>
            <th className="p-3 text-right">Qtd.</th>
            <th className="p-3 text-right">Unitário</th>
            <th className="p-3 text-right">Desc.</th>
            <th className="p-3 text-right">Total</th>
            {onAction && <th className="p-3 text-right">Ações</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr
              key={item.id}
              className={`border-t ${index === items.length - 1 ? "bg-primary/10" : ""}`}
            >
              <td className="p-3">
                <span className="mb-1 block text-xs text-muted-foreground">{item.code}</span>
                <strong>{item.description}</strong>
                <span className="ml-2 text-xs text-muted-foreground">{item.item_kind==="service"?"Serviço":"Produto"} · {item.unit??(item.sold_by_weight?"KG":"UN")}</span>
                {index === items.length - 1 && (
                  <span className="ml-2 text-[10px] font-semibold text-muted-foreground">
                    ÚLTIMA LINHA
                  </span>
                )}
              </td>
              <td className="p-3 text-right tabular">
                {onAction ? (
                  <button
                    disabled={disabled}
                    className="rounded border px-2 py-1 hover:bg-muted disabled:opacity-50"
                    aria-label={`Quantidade de ${item.description}`}
                    onClick={() => onAction("quantity", item)}
                  >
                    {qty(item.quantity)}
                  </button>
                ) : (
                  qty(item.quantity)
                )}
              </td>
              <td className="p-3 text-right tabular">{brl(item.unit_price)}</td>
              <td className="p-3 text-right tabular">{brl(item.discount)}</td>
              <td className="p-3 text-right font-semibold tabular">
                {brl(lineTotal(item.unit_price, item.quantity) - item.discount)}
              </td>
              {onAction && (
                <td className="p-3">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={disabled}
                      aria-label={`Alterar preço de ${item.description}`}
                      onClick={() => onAction("price", item)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      disabled={disabled}
                      aria-label={`Cancelar ${item.description}`}
                      onClick={() => onAction("remove", item)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && (
        <div className="flex min-h-72 flex-col items-center justify-center px-5 text-center">
          <span className="mb-3 text-4xl text-muted-foreground">▤</span>
          <h2 className="text-lg font-semibold">Pronto para o próximo cliente</h2>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            Pesquise em {catalogLabel.toLocaleLowerCase("pt-BR")} para iniciar o atendimento.
          </p>
        </div>
      )}
    </div>
  );
}
