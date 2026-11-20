import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronsUpDown, Loader2 } from "lucide-react";
import { findTaxClassifications } from "@/lib/tax-classification.functions";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandItem, CommandGroup } from "@/components/ui/command";

export function TaxClassificationPicker({ value, onChange }: { value: string; onChange: (code: string, cst: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [description, setDescription] = useState("");
  const lookup = useServerFn(findTaxClassifications);
  const result = useQuery({ queryKey: ["tax-classification", query], queryFn: () => lookup({ data: { query } }), enabled: open, staleTime: 3600000, retry: 1 });
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button type="button" variant="outline" role="combobox" aria-label="Classificação CBS e IBS" aria-expanded={open} className="h-auto min-h-10 w-full justify-between whitespace-normal text-left font-normal"><span className="min-w-0 break-words">{value ? `${value}${description ? ` — ${description}` : ""}` : "Selecionar classificação"}</span><ChevronsUpDown className="ml-2 shrink-0" /></Button></PopoverTrigger>
    <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
      <Command shouldFilter={false}><CommandInput placeholder="Código, CST ou descrição" value={query} onValueChange={setQuery} maxLength={120} /><CommandList>
        {result.isFetching ? <p className="flex items-center gap-2 p-3 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Consultando…</p> : result.isError ? <div className="p-3 text-sm text-destructive">Consulta oficial indisponível<Button type="button" variant="ghost" onClick={() => result.refetch()}>Tentar novamente</Button></div> : result.data?.entries.length ? <CommandGroup>{result.data.entries.map((entry) => <CommandItem key={entry.code} value={entry.code} className="items-start" onSelect={() => { onChange(entry.code, entry.cst); setDescription(entry.description); setOpen(false); }}><span className="shrink-0 font-mono text-xs">{entry.code}<br />CST {entry.cst}</span><span className="min-w-0 break-words text-xs">{entry.description}</span></CommandItem>)}</CommandGroup> : <p className="p-3 text-sm text-muted-foreground">Nenhuma classificação encontrada</p>}
      </CommandList></Command><div className="border-t p-2 text-xs text-muted-foreground">Fonte: Portal DFe · SVRS</div>
    </PopoverContent>
  </Popover>;
}