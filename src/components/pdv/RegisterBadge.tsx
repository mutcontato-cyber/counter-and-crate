import { Monitor } from "lucide-react";

// Cor fixa por caixa: o número do nome (Caixa 01, Caixa 02...) define a cor,
// então cada caixa mantém sempre a mesma identificação visual.
const PALETTE = [
  "bg-blue-100 text-blue-800 border-blue-300",
  "bg-emerald-100 text-emerald-800 border-emerald-300",
  "bg-amber-100 text-amber-800 border-amber-300",
  "bg-rose-100 text-rose-800 border-rose-300",
  "bg-violet-100 text-violet-800 border-violet-300",
  "bg-cyan-100 text-cyan-800 border-cyan-300",
  "bg-orange-100 text-orange-800 border-orange-300",
  "bg-lime-100 text-lime-800 border-lime-300",
  "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300",
  "bg-teal-100 text-teal-800 border-teal-300",
  "bg-indigo-100 text-indigo-800 border-indigo-300",
  "bg-red-100 text-red-800 border-red-300",
];

export function registerColorClass(name: string, id?: string) {
  const number = name.match(/\d+/)?.[0];
  if (number) return PALETTE[(parseInt(number, 10) - 1 + PALETTE.length) % PALETTE.length]!;
  const seed = id ?? name;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length]!;
}

export function RegisterBadge({ name, id }: { name: string; id?: string | undefined }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${registerColorClass(name, id)}`}
    >
      <Monitor className="size-3.5" aria-hidden />
      {name}
    </span>
  );
}
