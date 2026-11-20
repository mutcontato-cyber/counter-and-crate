import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useCompany } from "@/hooks/use-company";
import { storesQuery } from "@/lib/queries";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function StoreSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ctx = useCompany();
  const { data } = useQuery(storesQuery(ctx.company_id));
  useEffect(() => {
    const firstStore = data?.[0];
    if (!value && firstStore) onChange(ctx.employee?.store_id ?? firstStore.id);
  }, [value, data, ctx.employee?.store_id, onChange]);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-56"><SelectValue placeholder="Loja" /></SelectTrigger>
      <SelectContent>{data?.filter((s) => s.active).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
    </Select>
  );
}
