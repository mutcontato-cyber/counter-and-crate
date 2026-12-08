CREATE TABLE public.incoming_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  store_id uuid NOT NULL REFERENCES public.stores(id),
  access_key text NOT NULL,
  number text NOT NULL,
  series text,
  supplier_cnpj text,
  supplier_name text NOT NULL,
  supplier_id uuid REFERENCES public.suppliers(id),
  recipient_cnpj text,
  issued_at timestamptz,
  received_at timestamptz NOT NULL DEFAULT now(),
  total numeric NOT NULL DEFAULT 0,
  items_count integer NOT NULL DEFAULT 0,
  fiscal_status text NOT NULL DEFAULT 'nao_consultada',
  protocol text,
  conference_status text NOT NULL DEFAULT 'nao_iniciada',
  stock_status text NOT NULL DEFAULT 'pendente',
  source text NOT NULL DEFAULT 'xml_upload',
  xml text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  conference_started_at timestamptz,
  conference_finished_at timestamptz,
  approved_by uuid,
  approved_at timestamptz,
  UNIQUE (company_id, access_key)
);
CREATE TABLE public.incoming_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.incoming_invoices(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id),
  line integer NOT NULL,
  code text,
  barcode text,
  description text NOT NULL,
  ncm text,
  cfop text,
  unit text,
  quantity numeric NOT NULL,
  unit_price numeric NOT NULL DEFAULT 0,
  discount numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  taxes jsonb NOT NULL DEFAULT '{}'::jsonb,
  product_id uuid REFERENCES public.products(id),
  received_qty numeric,
  check_status text NOT NULL DEFAULT 'pendente',
  note text,
  photo_paths text[] NOT NULL DEFAULT '{}',
  checked_by uuid,
  checked_at timestamptz,
  entered_qty numeric,
  UNIQUE (invoice_id, line)
);
CREATE TABLE public.incoming_invoice_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id uuid NOT NULL REFERENCES public.incoming_invoices(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id),
  user_id uuid,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.incoming_invoices, public.incoming_invoice_items, public.incoming_invoice_events TO authenticated;
GRANT ALL ON public.incoming_invoices, public.incoming_invoice_items, public.incoming_invoice_events TO service_role;
ALTER TABLE public.incoming_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incoming_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incoming_invoice_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read invoices" ON public.incoming_invoices FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "members read invoice items" ON public.incoming_invoice_items FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "members read invoice events" ON public.incoming_invoice_events FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE INDEX ON public.incoming_invoice_items(invoice_id);
CREATE INDEX ON public.incoming_invoice_events(invoice_id);
CREATE INDEX ON public.incoming_invoices(company_id, received_at DESC);

CREATE OR REPLACE FUNCTION public._nfe_log(p_inv uuid, p_company uuid, p_action text, p_details jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  insert into public.incoming_invoice_events(invoice_id, company_id, user_id, action, details) values (p_inv, p_company, auth.uid(), p_action, coalesce(p_details,'{}'::jsonb));
  select public.write_audit(p_company, 'nfe_'||p_action, 'incoming_invoice', p_inv::text, p_details);
$$;

CREATE OR REPLACE FUNCTION public.import_incoming_invoice(p_store uuid, p_xml text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  v_company uuid; v_cnpj text; doc xml; ns text[] := ARRAY[ARRAY['n','http://www.portalfiscal.inf.br/nfe']];
  v_key text; v_dest text; v_id uuid; v_sup uuid; v_emit text; v_cstat text; d xml; n int := 0;
  v_bar text;
begin
  select company_id into v_company from public.stores where id = p_store;
  if v_company is null then raise exception 'Loja inválida'; end if;
  if not public.has_any_role(v_company, array['proprietario','gerente_geral']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  if length(p_xml) > 3000000 then raise exception 'Arquivo XML muito grande'; end if;
  begin doc := xmlparse(document p_xml); exception when others then raise exception 'Arquivo XML inválido'; end;
  v_key := regexp_replace(coalesce((xpath('//n:infNFe/@Id', doc, ns))[1]::text, ''), '\D', '', 'g');
  if length(v_key) <> 44 then raise exception 'O arquivo não é uma NF-e válida (chave de acesso não encontrada)'; end if;
  v_dest := regexp_replace(coalesce((xpath('//n:infNFe/n:dest/n:CNPJ/text()', doc, ns))[1]::text, (xpath('//n:infNFe/n:dest/n:CPF/text()', doc, ns))[1]::text, ''), '\D', '', 'g');
  select regexp_replace(coalesce(cnpj,''), '\D', '', 'g') into v_cnpj from public.companies where id = v_company;
  if v_cnpj <> '' and v_dest <> v_cnpj then raise exception 'Esta nota não foi emitida para o CNPJ da empresa'; end if;
  if exists (select 1 from public.incoming_invoices where company_id = v_company and access_key = v_key) then raise exception 'Esta nota já foi importada'; end if;
  v_emit := regexp_replace(coalesce((xpath('//n:infNFe/n:emit/n:CNPJ/text()', doc, ns))[1]::text, ''), '\D', '', 'g');
  select id into v_sup from public.suppliers where company_id = v_company and regexp_replace(coalesce(cnpj,''), '\D', '', 'g') = v_emit and v_emit <> '' limit 1;
  v_cstat := (xpath('//n:protNFe/n:infProt/n:cStat/text()', doc, ns))[1]::text;
  insert into public.incoming_invoices(company_id, store_id, access_key, number, series, supplier_cnpj, supplier_name, supplier_id, recipient_cnpj, issued_at, total, fiscal_status, protocol, xml, created_by)
  values (v_company, p_store, v_key,
    coalesce((xpath('//n:infNFe/n:ide/n:nNF/text()', doc, ns))[1]::text, '?'),
    (xpath('//n:infNFe/n:ide/n:serie/text()', doc, ns))[1]::text,
    v_emit,
    coalesce((xpath('//n:infNFe/n:emit/n:xNome/text()', doc, ns))[1]::text, 'Fornecedor'),
    v_sup, v_dest,
    nullif(coalesce((xpath('//n:infNFe/n:ide/n:dhEmi/text()', doc, ns))[1]::text, (xpath('//n:infNFe/n:ide/n:dEmi/text()', doc, ns))[1]::text), '')::timestamptz,
    coalesce(((xpath('//n:infNFe/n:total/n:ICMSTot/n:vNF/text()', doc, ns))[1]::text)::numeric, 0),
    case when v_cstat in ('100','150') then 'autorizada_xml' when v_cstat is null then 'sem_protocolo' else 'protocolo_'||v_cstat end,
    (xpath('//n:protNFe/n:infProt/n:nProt/text()', doc, ns))[1]::text,
    p_xml, auth.uid())
  returning id into v_id;
  for d in select unnest(xpath('//n:infNFe/n:det', doc, ns)) loop
    n := n + 1;
    v_bar := nullif((xpath('/n:det/n:prod/n:cEAN/text()', d, ns))[1]::text, 'SEM GTIN');
    insert into public.incoming_invoice_items(invoice_id, company_id, line, code, barcode, description, ncm, cfop, unit, quantity, unit_price, discount, total, taxes, product_id)
    values (v_id, v_company,
      coalesce(((xpath('/n:det/@nItem', d, ns))[1]::text)::int, n),
      (xpath('/n:det/n:prod/n:cProd/text()', d, ns))[1]::text,
      v_bar,
      coalesce((xpath('/n:det/n:prod/n:xProd/text()', d, ns))[1]::text, 'Item'),
      (xpath('/n:det/n:prod/n:NCM/text()', d, ns))[1]::text,
      (xpath('/n:det/n:prod/n:CFOP/text()', d, ns))[1]::text,
      (xpath('/n:det/n:prod/n:uCom/text()', d, ns))[1]::text,
      coalesce(((xpath('/n:det/n:prod/n:qCom/text()', d, ns))[1]::text)::numeric, 0),
      coalesce(((xpath('/n:det/n:prod/n:vUnCom/text()', d, ns))[1]::text)::numeric, 0),
      coalesce(((xpath('/n:det/n:prod/n:vDesc/text()', d, ns))[1]::text)::numeric, 0),
      coalesce(((xpath('/n:det/n:prod/n:vProd/text()', d, ns))[1]::text)::numeric, 0),
      jsonb_strip_nulls(jsonb_build_object(
        'icms', ((xpath('/n:det/n:imposto/n:ICMS//n:vICMS/text()', d, ns))[1]::text)::numeric,
        'ipi', ((xpath('/n:det/n:imposto/n:IPI//n:vIPI/text()', d, ns))[1]::text)::numeric,
        'pis', ((xpath('/n:det/n:imposto/n:PIS//n:vPIS/text()', d, ns))[1]::text)::numeric,
        'cofins', ((xpath('/n:det/n:imposto/n:COFINS//n:vCOFINS/text()', d, ns))[1]::text)::numeric,
        'icms_st', ((xpath('/n:det/n:imposto/n:ICMS//n:vICMSST/text()', d, ns))[1]::text)::numeric)),
      (select id from public.products where company_id = v_company and v_bar is not null and barcode = v_bar limit 1));
  end loop;
  if n = 0 then raise exception 'A nota não possui itens'; end if;
  update public.incoming_invoices set items_count = n where id = v_id;
  perform public._nfe_log(v_id, v_company, 'importada', jsonb_build_object('chave', v_key, 'itens', n));
  return v_id;
end $$;

CREATE OR REPLACE FUNCTION public.start_invoice_conference(p_invoice uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare i public.incoming_invoices;
begin
  select * into i from public.incoming_invoices where id = p_invoice for update;
  if i.id is null then raise exception 'Nota não encontrada'; end if;
  if not public.has_any_role(i.company_id, array['proprietario','gerente_geral']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  if i.conference_status <> 'nao_iniciada' then return; end if;
  update public.incoming_invoices set conference_status = 'em_andamento', conference_started_at = now() where id = p_invoice;
  perform public._nfe_log(p_invoice, i.company_id, 'conferencia_iniciada', '{}');
end $$;

CREATE OR REPLACE FUNCTION public.check_invoice_item(p_item uuid, p_received numeric, p_status text, p_note text, p_photos text[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare it public.incoming_invoice_items; i public.incoming_invoices; v_status text := p_status;
begin
  select * into it from public.incoming_invoice_items where id = p_item;
  select * into i from public.incoming_invoices where id = it.invoice_id for update;
  if i.id is null then raise exception 'Item não encontrado'; end if;
  if not public.has_any_role(i.company_id, array['proprietario','gerente_geral','estoquista','conferente']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  if i.conference_status <> 'em_andamento' then raise exception 'A conferência desta nota não está em andamento'; end if;
  if v_status not in ('ok','produto_diferente','danificado','vencido','nao_chegou') then raise exception 'Situação inválida'; end if;
  if v_status = 'nao_chegou' then p_received := 0; end if;
  if p_received is null or p_received < 0 then raise exception 'Quantidade inválida'; end if;
  if v_status = 'ok' then
    v_status := case when p_received < it.quantity then 'falta' when p_received > it.quantity then 'sobra' else 'ok' end;
  end if;
  if exists (select 1 from unnest(coalesce(p_photos,'{}')) ph where ph not like i.company_id::text || '/' || i.id::text || '/%') then raise exception 'Foto inválida'; end if;
  update public.incoming_invoice_items set received_qty = p_received, check_status = v_status,
    note = nullif(left(trim(coalesce(p_note,'')),500),''), photo_paths = coalesce(p_photos,'{}'), checked_by = auth.uid(), checked_at = now()
  where id = p_item;
  perform public._nfe_log(i.id, i.company_id, 'item_conferido', jsonb_build_object('linha', it.line, 'situacao', v_status, 'recebido', p_received, 'faturado', it.quantity));
end $$;

CREATE OR REPLACE FUNCTION public.finish_invoice_conference(p_invoice uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare i public.incoming_invoices; v_div int;
begin
  select * into i from public.incoming_invoices where id = p_invoice for update;
  if i.id is null then raise exception 'Nota não encontrada'; end if;
  if not public.has_any_role(i.company_id, array['proprietario','gerente_geral','estoquista','conferente']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  if i.conference_status <> 'em_andamento' then raise exception 'A conferência não está em andamento'; end if;
  if exists (select 1 from public.incoming_invoice_items where invoice_id = p_invoice and check_status = 'pendente') then raise exception 'Ainda há itens sem conferência'; end if;
  select count(*) into v_div from public.incoming_invoice_items where invoice_id = p_invoice and check_status <> 'ok';
  update public.incoming_invoices set conference_status = case when v_div > 0 then 'divergente' else 'concluida' end,
    stock_status = case when v_div > 0 then 'bloqueada' else 'pendente' end, conference_finished_at = now() where id = p_invoice;
  perform public._nfe_log(p_invoice, i.company_id, 'conferencia_concluida', jsonb_build_object('divergencias', v_div));
  return case when v_div > 0 then 'divergente' else 'concluida' end;
end $$;

CREATE OR REPLACE FUNCTION public.link_invoice_item(p_item uuid, p_product uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare it public.incoming_invoice_items; i public.incoming_invoices;
begin
  select * into it from public.incoming_invoice_items where id = p_item;
  select * into i from public.incoming_invoices where id = it.invoice_id;
  if i.id is null then raise exception 'Item não encontrado'; end if;
  if not public.is_owner(i.company_id) then raise exception 'Somente o proprietário'; end if;
  if i.stock_status in ('integral','parcial') then raise exception 'A entrada desta nota já foi feita'; end if;
  if p_product is not null and not exists (select 1 from public.products where id = p_product and company_id = i.company_id and item_kind <> 'servico') then raise exception 'Produto inválido'; end if;
  update public.incoming_invoice_items set product_id = p_product where id = p_item;
  perform public._nfe_log(i.id, i.company_id, 'item_vinculado', jsonb_build_object('linha', it.line, 'produto', p_product));
end $$;

CREATE OR REPLACE FUNCTION public.approve_invoice_entry(p_invoice uuid, p_mode text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare i public.incoming_invoices; it record; v_qty numeric; v_n int := 0;
begin
  select * into i from public.incoming_invoices where id = p_invoice for update;
  if i.id is null then raise exception 'Nota não encontrada'; end if;
  if not public.is_owner(i.company_id) then raise exception 'Somente o proprietário aprova a entrada'; end if;
  if i.stock_status in ('integral','parcial') then return jsonb_build_object('status', i.stock_status, 'itens', 0); end if;
  if i.conference_status not in ('concluida','divergente') then raise exception 'Conclua a conferência antes da entrada no estoque'; end if;
  if p_mode not in ('integral','parcial') then raise exception 'Tipo de entrada inválido'; end if;
  if p_mode = 'integral' and i.conference_status = 'divergente' then raise exception 'Há divergências: use a entrada parcial ou resolva com o fornecedor'; end if;
  if exists (select 1 from public.incoming_invoice_items where invoice_id = p_invoice and product_id is null
      and (p_mode = 'integral' or check_status in ('ok','falta','sobra'))) then
    raise exception 'Vincule todos os itens recebidos a um produto cadastrado'; end if;
  for it in select x.*, p.conversion_factor from public.incoming_invoice_items x join public.products p on p.id = x.product_id
      where x.invoice_id = p_invoice order by x.line loop
    v_qty := case when p_mode = 'integral' then it.quantity
                  when it.check_status = 'ok' then it.quantity
                  when it.check_status = 'falta' then it.received_qty
                  when it.check_status = 'sobra' then it.quantity
                  else 0 end;
    if v_qty > 0 then
      perform public._apply_stock(i.company_id, i.store_id, it.product_id, 'entrada', v_qty * coalesce(nullif(it.conversion_factor,0),1),
        'NF-e '||i.number||' — '||i.supplier_name, null, i.id, 'nfe:'||it.id::text);
      v_n := v_n + 1;
    end if;
    update public.incoming_invoice_items set entered_qty = v_qty where id = it.id;
  end loop;
  update public.incoming_invoices set stock_status = p_mode, approved_by = auth.uid(), approved_at = now() where id = p_invoice;
  perform public._nfe_log(p_invoice, i.company_id, 'entrada_aprovada', jsonb_build_object('tipo', p_mode, 'itens', v_n));
  return jsonb_build_object('status', p_mode, 'itens', v_n);
end $$;

CREATE OR REPLACE FUNCTION public.log_invoice_occurrence(p_invoice uuid, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare i public.incoming_invoices;
begin
  select * into i from public.incoming_invoices where id = p_invoice;
  if i.id is null then raise exception 'Nota não encontrada'; end if;
  if not public.has_any_role(i.company_id, array['proprietario','gerente_geral']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  if length(trim(coalesce(p_note,''))) < 3 then raise exception 'Descreva a ocorrência'; end if;
  perform public._nfe_log(p_invoice, i.company_id, 'ocorrencia_fornecedor', jsonb_build_object('texto', left(trim(p_note), 2000)));
end $$;

REVOKE EXECUTE ON FUNCTION public._nfe_log(uuid, uuid, text, jsonb) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.import_incoming_invoice(uuid, text), public.start_invoice_conference(uuid), public.check_invoice_item(uuid, numeric, text, text, text[]), public.finish_invoice_conference(uuid), public.link_invoice_item(uuid, uuid), public.approve_invoice_entry(uuid, text), public.log_invoice_occurrence(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.import_incoming_invoice(uuid, text), public.start_invoice_conference(uuid), public.check_invoice_item(uuid, numeric, text, text, text[]), public.finish_invoice_conference(uuid), public.link_invoice_item(uuid, uuid), public.approve_invoice_entry(uuid, text), public.log_invoice_occurrence(uuid, text) TO authenticated;

CREATE POLICY "invoice photos read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'invoice-photos' AND public.is_member(((storage.foldername(name))[1])::uuid));
CREATE POLICY "invoice photos upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'invoice-photos' AND public.has_any_role(((storage.foldername(name))[1])::uuid, array['proprietario','gerente_geral','estoquista','conferente']::public.app_role[]));