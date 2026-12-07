import { useState } from "react";
import { ADJUSTMENT_TYPES, adjustmentValue } from "@/lib/business";
import { cartTotals, type PdvCart } from "@/lib/pdv-model";
import { brl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
export function AdjustmentForm({
  cart,
  busy,
  onSubmit,
}: {
  cart: PdvCart;
  busy: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const [itemId, setItem] = useState("");
  const [type, setType] = useState("percent");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const item = cart.items.find((i) => i.id === itemId);
  const original = item
    ? Math.round(item.quantity * item.unit_price * 100) / 100 - item.discount
    : cartTotals(cart.items, cart.discount, cart.surcharge).subtotal - cart.discount;
  let final: number | null = null;
  try {
    if (value !== "") final = adjustmentValue(original, type, Number(value));
  } catch {}
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (final !== null)
          onSubmit({
            item_id: itemId,
            adjustment_type: type,
            value: Number(value),
            reason,
            observations: notes,
          });
      }}
    >
      <fieldset disabled={busy} className="space-y-4">
        <div>
          <Label htmlFor="adjust-item">Produto, serviço ou atendimento</Label>
          <select
            id="adjust-item"
            className="mt-1 h-10 w-full rounded-md border bg-background px-3"
            value={itemId}
            onChange={(e) => {
              setItem(e.target.value);
              setValue("");
            }}
          >
            <option value="">Atendimento inteiro (sem acréscimos)</option>
            {cart.items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.description} · {brl(i.quantity * i.unit_price - i.discount)}
              </option>
            ))}
          </select>
        </div>
        <p className="rounded-lg bg-muted p-3 text-sm">
          Valor atual da linha / atendimento: <strong>{brl(original)}</strong>
        </p>
        <div>
          <Label htmlFor="adjust-type">Tipo de solicitação</Label>
          <select
            id="adjust-type"
            className="mt-1 h-10 w-full rounded-md border bg-background px-3"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setValue("");
            }}
          >
            {Object.entries(ADJUSTMENT_TYPES).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="adjust-value">
            {type === "percent"
              ? "Percentual de desconto (%)"
              : type === "fixed"
                ? "Desconto na linha / atendimento (R$)"
                : "Valor final desejado da linha / atendimento (R$)"}
          </Label>
          <Input
            id="adjust-value"
            required
            type="number"
            min="0"
            max={type === "percent" ? 100 : original}
            step="0.01"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <p className="text-sm">
          Valor final solicitado:{" "}
          <strong>{final !== null ? brl(final) : "Informe um valor válido"}</strong>
        </p>
        <div>
          <Label htmlFor="adjust-reason">Motivo da solicitação</Label>
          <Input
            id="adjust-reason"
            required
            minLength={3}
            maxLength={2000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="adjust-notes">Observações adicionais</Label>
          <Textarea
            id="adjust-notes"
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Nenhum valor muda antes da aprovação. O desconto da linha é separado do desconto geral já
          aplicado; confira o total final.
        </p>
        <Button type="submit" className="w-full" disabled={busy || final === null}>
          Enviar solicitação de ajuste
        </Button>
      </fieldset>
    </form>
  );
}
