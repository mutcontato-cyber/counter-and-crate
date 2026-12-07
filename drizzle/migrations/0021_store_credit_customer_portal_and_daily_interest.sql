CREATE TABLE public.store_credit_settings (store_id uuid PRIMARY KEY REFERENCES public.stores(id),company_id uuid NOT NULL REFERENCES public.companies(id),daily_interest_percent numeric NOT NULL DEFAULT 0 CHECK(daily_interest_percent BETWEEN 0 AND 100),late_fee_percent numeric NOT NULL DEFAULT 0 CHECK(late_fee_percent BETWEEN 0 AND 100),grace_days integer NOT NULL DEFAULT 0 CHECK(grace_days BETWEEN 0 AND 365),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE ON public.store_credit_settings TO authenticated; GRANT ALL ON public.store_credit_settings TO service_role;
ALTER TABLE public.store_credit_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY credit_settings_read ON public.store_credit_settings FOR SELECT TO authenticated USING(public.is_member(company_id));
CREATE POLICY credit_settings_insert ON public.store_credit_settings FOR INSERT TO authenticated WITH CHECK(public.is_owner(company_id) AND EXISTS(SELECT 1 FROM public.stores s WHERE s.id=store_id AND s.company_id=store_credit_settings.company_id));
CREATE POLICY credit_settings_update ON public.store_credit_settings FOR UPDATE TO authenticated USING(public.is_owner(company_id)) WITH CHECK(public.is_owner(company_id) AND EXISTS(SELECT 1 FROM public.stores s WHERE s.id=store_id AND s.company_id=store_credit_settings.company_id));
CREATE INDEX store_credit_settings_company_idx ON public.store_credit_settings(company_id);
CREATE TABLE public.customer_portal_links (customer_id uuid PRIMARY KEY REFERENCES public.commercial_records(id),company_id uuid NOT NULL REFERENCES public.companies(id),user_id uuid,email text NOT NULL,invitation_hash text,expires_at timestamptz,linked_at timestamptz);
GRANT SELECT(customer_id,company_id,user_id) ON public.customer_portal_links TO authenticated; GRANT ALL ON public.customer_portal_links TO service_role;
ALTER TABLE public.customer_portal_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY portal_link_read ON public.customer_portal_links FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE INDEX portal_links_company_idx ON public.customer_portal_links(company_id); CREATE INDEX portal_links_user_idx ON public.customer_portal_links(user_id);
CREATE TABLE public.credit_receivables (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL REFERENCES public.companies(id),store_id uuid NOT NULL REFERENCES public.stores(id),sale_id uuid NOT NULL UNIQUE REFERENCES public.sales(id),customer_id uuid NOT NULL REFERENCES public.commercial_records(id),principal numeric NOT NULL CHECK(principal>0),due_date date NOT NULL,daily_interest_percent numeric NOT NULL DEFAULT 0,late_fee_percent numeric NOT NULL DEFAULT 0,grace_days integer NOT NULL DEFAULT 0,status text NOT NULL DEFAULT 'aberto' CHECK(status IN ('aberto','pago','cancelado')),paid_total numeric,paid_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.credit_receivables TO authenticated; GRANT ALL ON public.credit_receivables TO service_role;
ALTER TABLE public.credit_receivables ENABLE ROW LEVEL SECURITY;
CREATE POLICY credit_staff_read ON public.credit_receivables FOR SELECT TO authenticated USING(public.has_any_role(company_id,ARRAY['proprietario','gerente_geral','financeiro','contador']::public.app_role[]));
CREATE POLICY credit_customer_read ON public.credit_receivables FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.customer_portal_links l WHERE l.customer_id=credit_receivables.customer_id AND l.company_id=credit_receivables.company_id AND l.user_id=auth.uid()));
CREATE INDEX credit_company_due_idx ON public.credit_receivables(company_id,status,due_date); CREATE INDEX credit_store_idx ON public.credit_receivables(store_id); CREATE INDEX credit_customer_idx ON public.credit_receivables(customer_id);
CREATE TABLE public.credit_receipts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),debt_id uuid NOT NULL UNIQUE REFERENCES public.credit_receivables(id),company_id uuid NOT NULL REFERENCES public.companies(id),principal numeric NOT NULL,interest numeric NOT NULL,late_fee numeric NOT NULL,total numeric NOT NULL,method text NOT NULL,note text NOT NULL,received_by uuid NOT NULL,received_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.credit_receipts TO authenticated; GRANT ALL ON public.credit_receipts TO service_role;
ALTER TABLE public.credit_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY credit_receipts_read ON public.credit_receipts FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.credit_receivables d WHERE d.id=debt_id));
CREATE INDEX credit_receipts_company_idx ON public.credit_receipts(company_id);
CREATE OR REPLACE FUNCTION public.credit_amounts(p_principal numeric,p_due date,p_daily numeric,p_fee numeric,p_grace integer,p_as_of date) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$ SELECT jsonb_build_object('principal',round(p_principal,2),'days',greatest(0,p_as_of-p_due-p_grace),'interest',round(p_principal*p_daily/100*greatest(0,p_as_of-p_due-p_grace),2),'late_fee',CASE WHEN p_as_of>p_due+p_grace THEN round(p_principal*p_fee/100,2) ELSE 0 END,'total',round(p_principal,2)+round(p_principal*p_daily/100*greatest(0,p_as_of-p_due-p_grace),2)+CASE WHEN p_as_of>p_due+p_grace THEN round(p_principal*p_fee/100,2) ELSE 0 END) $$;
REVOKE ALL ON FUNCTION public.credit_amounts(numeric,date,numeric,numeric,integer,date) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.credit_amounts(numeric,date,numeric,numeric,integer,date) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.credit_validate_payment(p_company uuid,p_pay jsonb) RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $$ BEGIN
IF NOT EXISTS(SELECT 1 FROM public.commercial_records WHERE id=(p_pay->>'customer_id')::uuid AND company_id=p_company AND kind='customer' AND status NOT IN ('cancelado','inativo')) THEN RAISE EXCEPTION 'Selecione um cliente válido para vender fiado'; END IF;
IF p_pay->>'due_date' IS NULL OR (p_pay->>'due_date')::date<(now() AT TIME ZONE 'America/Sao_Paulo')::date OR (p_pay->>'due_date')::date>(now() AT TIME ZONE 'America/Sao_Paulo')::date+3650 THEN RAISE EXCEPTION 'Informe um vencimento válido para o fiado'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.credit_validate_payment(uuid,jsonb) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.credit_validate_payment(uuid,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.credit_invite(p_customer uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ DECLARE c public.commercial_records; v_email text; v_token text:=gen_random_uuid()::text||gen_random_uuid()::text; BEGIN
SELECT * INTO c FROM public.commercial_records WHERE id=p_customer AND kind='customer' AND status NOT IN ('cancelado','inativo');
IF c.id IS NULL OR NOT public.has_any_role(c.company_id,ARRAY['proprietario','gerente_geral']::public.app_role[]) THEN RAISE EXCEPTION 'Sem permissão para gerar acesso do cliente'; END IF;
v_email:=lower(trim(c.details->>'email')); IF v_email IS NULL OR v_email!~'^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'Cadastre um e-mail válido para o cliente antes de gerar o convite'; END IF;
PERFORM 1 FROM public.customer_portal_links WHERE customer_id=c.id FOR UPDATE;
IF EXISTS(SELECT 1 FROM public.customer_portal_links WHERE customer_id=c.id AND user_id IS NOT NULL) THEN RAISE EXCEPTION 'Este cliente já possui acesso vinculado'; END IF;
INSERT INTO public.customer_portal_links(customer_id,company_id,email,invitation_hash,expires_at) VALUES(c.id,c.company_id,v_email,encode(sha256(convert_to(v_token,'UTF8')),'hex'),now()+interval '7 days') ON CONFLICT(customer_id) DO UPDATE SET email=excluded.email,invitation_hash=excluded.invitation_hash,expires_at=excluded.expires_at WHERE customer_portal_links.user_id IS NULL;
PERFORM public.write_audit(c.company_id,'invite','customer_portal_links',c.id::text,'{}'); RETURN v_token; END $$;
REVOKE ALL ON FUNCTION public.credit_invite(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.credit_invite(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.credit_claim(p_token text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ DECLARE l public.customer_portal_links; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre em sua conta para vincular o convite'; END IF;
IF length(coalesce(p_token,''))<>72 THEN RAISE EXCEPTION 'Convite inválido'; END IF;
SELECT * INTO l FROM public.customer_portal_links WHERE invitation_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') AND expires_at>now() AND user_id IS NULL FOR UPDATE;
IF l.customer_id IS NULL OR l.email<>lower(coalesce(auth.jwt()->>'email','')) THEN RAISE EXCEPTION 'Convite inválido, expirado ou de outro e-mail'; END IF;
UPDATE public.customer_portal_links SET user_id=auth.uid(),linked_at=now(),invitation_hash=NULL,expires_at=NULL WHERE customer_id=l.customer_id; RETURN true; END $$;
REVOKE ALL ON FUNCTION public.credit_claim(text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.credit_claim(text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.credit_list(p_company uuid DEFAULT NULL,p_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ DECLARE staff boolean:=false; result jsonb; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre em sua conta'; END IF;
IF p_company IS NOT NULL THEN staff:=public.has_any_role(p_company,ARRAY['proprietario','gerente_geral','financeiro','contador']::public.app_role[]); IF NOT staff THEN RAISE EXCEPTION 'Sem acesso financeiro'; END IF; END IF;
SELECT coalesce(jsonb_agg(row_data),'[]'::jsonb) INTO result FROM (SELECT jsonb_build_object('id',d.id,'sale_id',d.sale_id,'company_id',d.company_id,'company',co.name,'store',st.name,'customer_id',d.customer_id,'customer',cu.name,'due_date',d.due_date,'created_at',d.created_at,'status',d.status,'principal',d.principal,'paid_total',d.paid_total,'paid_at',d.paid_at,'daily_interest_percent',d.daily_interest_percent,'late_fee_percent',d.late_fee_percent,'grace_days',d.grace_days,'amounts',public.credit_amounts(d.principal,d.due_date,d.daily_interest_percent,d.late_fee_percent,d.grace_days,coalesce((d.paid_at AT TIME ZONE 'America/Sao_Paulo')::date,(now() AT TIME ZONE 'America/Sao_Paulo')::date)),
'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('description',i.description,'quantity',i.quantity,'unit_price',i.unit_price,'total',i.total,'item_kind',i.item_kind)),'[]'::jsonb) FROM public.sale_items i WHERE i.sale_id=d.sale_id),
'payments',(SELECT coalesce(jsonb_agg(jsonb_build_object('method',p.method,'amount',p.amount)),'[]'::jsonb) FROM public.sale_payments p WHERE p.sale_id=d.sale_id),
'receipt',(SELECT jsonb_build_object('total',r.total,'method',r.method,'received_at',r.received_at) FROM public.credit_receipts r WHERE r.debt_id=d.id)) AS row_data
FROM public.credit_receivables d JOIN public.companies co ON co.id=d.company_id JOIN public.stores st ON st.id=d.store_id JOIN public.commercial_records cu ON cu.id=d.customer_id
WHERE (staff AND d.company_id=p_company) OR (p_company IS NULL AND EXISTS(SELECT 1 FROM public.customer_portal_links l WHERE l.customer_id=d.customer_id AND l.company_id=d.company_id AND l.user_id=auth.uid())) ORDER BY d.created_at DESC,d.id LIMIT 50 OFFSET least(greatest(p_page,0),10000)*50) rows; RETURN result; END $$;
REVOKE ALL ON FUNCTION public.credit_list(uuid,integer) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.credit_list(uuid,integer) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.credit_settle(p_debt uuid,p_amount numeric,p_method text,p_note text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ DECLARE d public.credit_receivables; a jsonb; BEGIN
SELECT * INTO d FROM public.credit_receivables WHERE id=p_debt FOR UPDATE;
IF d.id IS NULL OR NOT public.has_any_role(d.company_id,ARRAY['proprietario','gerente_geral']::public.app_role[]) THEN RAISE EXCEPTION 'Somente administrador ou gerente pode confirmar um recebimento'; END IF;
IF d.status<>'aberto' THEN RAISE EXCEPTION 'Esta dívida já foi paga ou cancelada'; END IF;
a:=public.credit_amounts(d.principal,d.due_date,d.daily_interest_percent,d.late_fee_percent,d.grace_days,(now() AT TIME ZONE 'America/Sao_Paulo')::date);
IF p_amount IS NULL OR round(p_amount,2)<>(a->>'total')::numeric OR p_method NOT IN ('dinheiro','pix_manual','debito_manual','credito_manual','outros') OR length(trim(coalesce(p_note,'')))<3 THEN RAISE EXCEPTION 'Confira o total atual, a forma de recebimento e informe uma observação'; END IF;
INSERT INTO public.credit_receipts(debt_id,company_id,principal,interest,late_fee,total,method,note,received_by) VALUES(d.id,d.company_id,d.principal,(a->>'interest')::numeric,(a->>'late_fee')::numeric,p_amount,p_method,left(p_note,2000),auth.uid());
UPDATE public.credit_receivables SET status='pago',paid_total=round(p_amount,2),paid_at=now() WHERE id=d.id;
PERFORM public.write_audit(d.company_id,'settle','credit_receivables',d.id::text,jsonb_build_object('amount',p_amount,'method',p_method)); RETURN true; END $$;
REVOKE ALL ON FUNCTION public.credit_settle(uuid,numeric,text,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.credit_settle(uuid,numeric,text,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.credit_sale_cancel() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ BEGIN
IF NEW.status='cancelada' AND OLD.status IS DISTINCT FROM NEW.status THEN PERFORM 1 FROM public.credit_receivables WHERE sale_id=NEW.id FOR UPDATE;
IF EXISTS(SELECT 1 FROM public.credit_receivables WHERE sale_id=NEW.id AND status='pago') THEN RAISE EXCEPTION 'Fiado já recebido. Resolva a devolução financeira antes de cancelar'; END IF;
UPDATE public.credit_receivables SET status='cancelado' WHERE sale_id=NEW.id AND status='aberto'; END IF; RETURN NEW; END $$;
CREATE TRIGGER credit_on_sale_cancel BEFORE UPDATE OF status ON public.sales FOR EACH ROW EXECUTE FUNCTION public.credit_sale_cancel();
DO $migration$ DECLARE def text; before text; BEGIN
SELECT pg_get_functiondef('public.pdv_command(uuid,text,jsonb,integer)'::regprocedure) INTO def; before:=def;
def:=replace(def,'v_record public.commercial_records;','v_record public.commercial_records;v_credit jsonb;v_terms public.store_credit_settings;');
def:=replace(def,'''vale_refeicao'',''outros'') OR','''vale_refeicao'',''outros'',''fiado'') OR');
def:=replace(def,E' END LOOP;\n c.payments:=p_payload->''payments'';',E' IF pay->>''method''=''fiado'' THEN PERFORM public.credit_validate_payment(s.company_id,pay); END IF;\n END LOOP;\n IF (SELECT count(*) FROM jsonb_array_elements(p_payload->''payments'') p WHERE p->>''method''=''fiado'')>1 THEN RAISE EXCEPTION ''Use apenas um fiado por venda''; END IF;\n c.payments:=p_payload->''payments'';');
def:=replace(def,' INSERT INTO public.sales(company_id,store_id,session_id',$patch$ SELECT x INTO v_credit FROM jsonb_array_elements(c.payments) x WHERE x->>'method'='fiado';
 IF v_credit IS NOT NULL THEN PERFORM public.credit_validate_payment(s.company_id,v_credit);
 IF (SELECT count(*) FROM jsonb_array_elements(c.payments) x WHERE x->>'method'='fiado')<>1 OR (SELECT sum(round((x->>'amount')::numeric,2)) FROM jsonb_array_elements(c.payments) x WHERE x->>'method'<>'dinheiro')>v_total THEN RAISE EXCEPTION 'O fiado não pode gerar troco nem exceder o saldo da venda'; END IF;
 SELECT * INTO v_record FROM public.commercial_records WHERE id=(v_credit->>'customer_id')::uuid;
 c.commercial_context:=c.commercial_context||jsonb_build_object('customer_id',v_record.id,'customer_name',v_record.name,'credit_due_date',v_credit->>'due_date'); END IF;
 INSERT INTO public.sales(company_id,store_id,session_id$patch$);
def:=replace(def,' INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(s.company_id,s.id,auth.uid(),''venda_finalizada''',$patch$ IF v_credit IS NOT NULL THEN SELECT * INTO v_terms FROM public.store_credit_settings WHERE store_id=s.store_id AND company_id=s.company_id;
 INSERT INTO public.credit_receivables(company_id,store_id,sale_id,customer_id,principal,due_date,daily_interest_percent,late_fee_percent,grace_days) VALUES(s.company_id,s.store_id,sid,(v_credit->>'customer_id')::uuid,round((v_credit->>'amount')::numeric,2),(v_credit->>'due_date')::date,coalesce(v_terms.daily_interest_percent,0),coalesce(v_terms.late_fee_percent,0),coalesce(v_terms.grace_days,0)); END IF;
 INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(s.company_id,s.id,auth.uid(),'venda_finalizada'$patch$);
IF def=before OR position('credit_validate_payment(s.company_id,pay)' IN def)=0 OR position('INSERT INTO public.credit_receivables' IN def)=0 THEN RAISE EXCEPTION 'Não foi possível localizar a operação para adicionar fiado'; END IF; EXECUTE def; END $migration$;