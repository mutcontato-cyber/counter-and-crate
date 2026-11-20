import { useEffect, useId, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { findOfficialNcm } from "@/lib/fiscal-catalog.functions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Command, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";

export function NcmAutocomplete({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const lookup = useServerFn(findOfficialNcm);
  const [text, setText] = useState(value);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    const close = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const result = useQuery({ queryKey: ["official-ncm", query], queryFn: () => lookup({ data: { query } }), enabled: query.length >= 2 && open, staleTime: 60 * 60 * 1000, retry: 1 });
  const entries = query === text.trim() ? result.data?.entries ?? [] : [];
  const select = (code: string) => { onChange(code); setText(code); setOpen(false); };
  return <div ref={root} className="relative min-w-0">
    <Command shouldFilter={false} value={entries[active]?.code ?? ""} className="overflow-visible bg-transparent">
      <Input aria-label="NCM" role="combobox" aria-expanded={open && text.trim().length >= 2} aria-controls={listId} aria-autocomplete="list"
        placeholder="Código ou descrição" value={text} maxLength={120} autoComplete="off"
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape" || event.key === "Tab") setOpen(false);
          if (!open) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault(); event.stopPropagation();
            setActive((index) => Math.max(0, Math.min(entries.length - 1, index + (event.key === "ArrowDown" ? 1 : -1))));
          }
          if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); const entry = entries[active]; if (entry) select(entry.code); }
        }}
        onChange={(event) => { const next = event.target.value; setText(next); setOpen(true); setActive(0); onChange(/^[\d.\s]*$/.test(next) ? next.replace(/\D/g, "").slice(0, 8) : ""); }} />
      {open && text.trim().length >= 2 && <div className="absolute top-full z-30 mt-1 w-full overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md">
        {query !== text.trim() || result.isFetching ? <div className="flex items-center gap-2 p-3 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Consultando NCM…</div>
          : result.isError ? <div className="flex items-center justify-between gap-2 p-3 text-sm text-destructive">Consulta oficial indisponível<Button type="button" size="icon" variant="ghost" aria-label="Tentar consulta novamente" onClick={() => result.refetch()}><RefreshCw /></Button></div>
          : <CommandList id={listId} className="max-h-64">
              {entries.length ? <CommandGroup>{entries.map((entry) => <CommandItem key={entry.code} value={entry.code} className="items-start" onSelect={() => select(entry.code)}>
                <span className="shrink-0 font-mono text-xs">{entry.code}</span><span className="min-w-0 whitespace-normal break-words text-xs leading-5">{entry.description}</span>
              </CommandItem>)}</CommandGroup> : <p className="p-3 text-sm text-muted-foreground">Nenhum NCM encontrado</p>}
            </CommandList>}
        {result.data && <div className="border-t px-3 py-2 text-xs text-muted-foreground">Siscomex · {result.data.updatedAt}</div>}
      </div>}
    </Command>
  </div>;
}