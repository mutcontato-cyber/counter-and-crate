ALTER TABLE public.inventory_count_items ADD COLUMN IF NOT EXISTS note text;

CREATE TABLE public.inventory_count_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  count_id uuid NOT NULL REFERENCES public.inventory_counts(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id),
  product_id uuid REFERENCES public.products(id),
  kind text NOT NULL CHECK (kind IN ('nao_cadastrado','info_incorreta','quantidade','outro')),
  barcode text,
  note text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.inventory_count_flags TO authenticated;
GRANT ALL ON public.inventory_count_flags TO service_role;
ALTER TABLE public.inventory_count_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read count flags" ON public.inventory_count_flags FOR SELECT TO authenticated USING (public.is_member(company_id));

CREATE OR REPLACE FUNCTION public.count_item_note(p_count uuid, p_product uuid, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare c public.inventory_counts;
begin
  select * into c from public.inventory_counts where id = p_count;
  if c.id is null or c.status <> 'aberta' then raise exception 'Inventário não está aberto'; end if;
  if not public.has_any_role(c.company_id, array['proprietario','gerente_geral','estoquista','conferente']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  update public.inventory_count_items set note = nullif(left(trim(coalesce(p_note,'')), 500), '')
   where count_id = p_count and product_id = p_product;
end $$;

CREATE OR REPLACE FUNCTION public.flag_count_issue(p_count uuid, p_kind text, p_product uuid, p_barcode text, p_note text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare c public.inventory_counts; v_id uuid;
begin
  select * into c from public.inventory_counts where id = p_count;
  if c.id is null or c.status <> 'aberta' then raise exception 'Inventário não está aberto'; end if;
  if not public.has_any_role(c.company_id, array['proprietario','gerente_geral','estoquista','conferente']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  if p_product is not null and not exists (select 1 from public.products where id = p_product and company_id = c.company_id) then raise exception 'Produto inválido'; end if;
  if length(trim(coalesce(p_note,''))) < 3 then raise exception 'Descreva a divergência'; end if;
  insert into public.inventory_count_flags(count_id, company_id, product_id, kind, barcode, note, created_by)
  values (p_count, c.company_id, p_product, p_kind, nullif(left(trim(coalesce(p_barcode,'')),60),''), left(trim(p_note),500), auth.uid())
  returning id into v_id;
  perform public.write_audit(c.company_id, 'conferencia_divergencia', 'inventory_count', p_count::text, jsonb_build_object('kind', p_kind, 'product_id', p_product));
  return v_id;
end $$;

REVOKE EXECUTE ON FUNCTION public.count_item_note(uuid, uuid, text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.flag_count_issue(uuid, text, uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.count_item_note(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.flag_count_issue(uuid, text, uuid, text, text) TO authenticated;