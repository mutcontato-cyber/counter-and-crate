import { useState } from "react";
import { ADJUSTMENT_TYPES, adjustmentValue } from "@/lib/business";
import type { PdvCart } from "@/lib/pdv-model";
import { brl, qty } from "@/lib/format";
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
    : 0;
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
          <Label htmlFor="adjust-item">Produto do desconto</Label>
          <select
            id="adjust-item"
            required
            className="mt-1 h-10 w-full rounded-md border bg-background px-3"
            value={itemId}
            onChange={(e) => {
              setItem(e.target.value);
              setValue("");
            }}
          >
            <option value="">Selecione o produto…</option>
            {cart.items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.description} · {qty(i.quantity)} × {brl(i.unit_price)} ={" "}
                {brl(i.quantity * i.unit_price - i.discount)}
              </option>
            ))}
          </select>
        </div>
        {item ? (
          <div className="rounded-lg bg-muted p-3 text-sm">
            <p className="font-semibold">{item.description}</p>
            <p className="mt-1">
              {qty(item.quantity)} × {brl(item.unit_price)}
              {item.discount > 0 ? ` − desconto já aplicado ${brl(item.discount)}` : ""} ={" "}
              <strong>{brl(original)}</strong>
            </p>
          </div>
        ) : (
          <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            Selecione o produto para ver o valor e pedir o desconto.
          </p>
        )}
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
                ? "Desconto neste produto (R$)"
                : "Valor final desejado deste produto (R$)"}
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
          {final !== null && item ? (
            <>
              Desconto pedido: <strong>{brl(original - final)}</strong> · Valor final do
              produto: <strong>{brl(final)}</strong>
            </>
          ) : (
            "Informe o desconto para ver o valor final."
          )}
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
          Nenhum valor muda antes da aprovação. O administrador vê o produto, o valor e a margem
          antes de decidir.
        </p>
        <Button type="submit" className="w-full" disabled={busy || final === null || !item}>
          Enviar solicitação de ajuste
        </Button>
      </fieldset>
    </form>
  );
}
