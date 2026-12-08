import { toPtBr } from "./error-pt";
export const brl = (n: number | null | undefined) =>
  (Number(n ?? 0)).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const qty = (n: number | null | undefined) =>
  Number(n ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
export const dt = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
export function errMsg(e: unknown) {
  if (e && typeof e === "object" && "message" in e) return toPtBr(String((e as { message: string }).message));
  return "Erro inesperado";
}
