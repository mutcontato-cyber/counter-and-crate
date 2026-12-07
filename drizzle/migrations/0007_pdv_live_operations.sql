CREATE OR REPLACE FUNCTION public.pdv_supervisor(p_company uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.has_any_role(p_company, ARRAY['proprietario','gerente_geral']::public.app_role[]) $$;
REVOKE ALL ON FUNCTION public.pdv_supervisor(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pdv_supervisor(uuid) TO authenticated,service_role;

CREATE TABLE public.pdv_settings(company_id uuid PRIMARY KEY REFERENCES public.companies(id), merge_items boolean NOT NULL DEFAULT true, require_removal_approval boolean NOT NULL DEFAULT true, operator_discount_percent numeric NOT NULL DEFAULT 0 CHECK(operator_discount_percent BETWEEN 0 AND 100), allow_price_change boolean NOT NULL DEFAULT true);
GRANT SELECT,INSERT,UPDATE ON public.pdv_settings TO authenticated;
GRANT ALL ON public.pdv_settings TO service_role;
ALTER TABLE public.pdv_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY pdv_settings_read ON public.pdv_settings FOR SELECT TO authenticated USING(public.has_any_role(company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]));
CREATE POLICY pdv_settings_insert ON public.pdv_settings FOR INSERT TO authenticated WITH CHECK(public.is_owner(company_id));
CREATE POLICY pdv_settings_update ON public.pdv_settings FOR UPDATE TO authenticated USING(public.is_owner(company_id)) WITH CHECK(public.is_owner(company_id));

CREATE TABLE public.pdv_carts(session_id uuid PRIMARY KEY REFERENCES public.cash_sessions(id),company_id uuid NOT NULL REFERENCES public.companies(id),operator_id uuid NOT NULL, sale_token uuid NOT NULL DEFAULT gen_random_uuid(),revision integer NOT NULL DEFAULT 0,items jsonb NOT NULL DEFAULT '[]',payments jsonb NOT NULL DEFAULT '[]',discount numeric NOT NULL DEFAULT 0,surcharge numeric NOT NULL DEFAULT 0,stage text NOT NULL DEFAULT 'aguardando',updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.pdv_carts TO authenticated;
GRANT ALL ON public.pdv_carts TO service_role;
ALTER TABLE public.pdv_carts ENABLE ROW LEVEL SECURITY;
CREATE POLICY pdv_carts_read ON public.pdv_carts FOR SELECT TO authenticated USING(public.has_any_role(company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]) AND (operator_id=auth.uid() OR public.pdv_supervisor(company_id)));
CREATE INDEX pdv_carts_company_idx ON public.pdv_carts(company_id);
CREATE INDEX pdv_carts_operator_idx ON public.pdv_carts(operator_id);

CREATE TABLE public.pdv_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL REFERENCES public.companies(id),session_id uuid NOT NULL REFERENCES public.cash_sessions(id),sale_token uuid NOT NULL,revision integer NOT NULL,action text NOT NULL,payload jsonb NOT NULL,reason text NOT NULL,requested_by uuid NOT NULL,requested_at timestamptz NOT NULL DEFAULT now(),status text NOT NULL DEFAULT 'pendente',decided_by uuid,decided_at timestamptz,decision_note text);
GRANT SELECT ON public.pdv_requests TO authenticated;
GRANT ALL ON public.pdv_requests TO service_role;
ALTER TABLE public.pdv_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY pdv_requests_read ON public.pdv_requests FOR SELECT TO authenticated USING(public.has_any_role(company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]) AND (requested_by=auth.uid() OR public.pdv_supervisor(company_id)));
CREATE INDEX pdv_requests_company_status_idx ON public.pdv_requests(company_id,status);
CREATE INDEX pdv_requests_session_idx ON public.pdv_requests(session_id);
CREATE INDEX pdv_requests_requested_idx ON public.pdv_requests(requested_by);
CREATE UNIQUE INDEX pdv_requests_one_pending ON public.pdv_requests(session_id) WHERE status='pendente';

CREATE TABLE public.pdv_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,company_id uuid NOT NULL REFERENCES public.companies(id),session_id uuid NOT NULL REFERENCES public.cash_sessions(id),user_id uuid NOT NULL,action text NOT NULL,details jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.pdv_events TO authenticated;
GRANT ALL ON public.pdv_events TO service_role;
ALTER TABLE public.pdv_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY pdv_events_read ON public.pdv_events FOR SELECT TO authenticated USING(public.pdv_supervisor(company_id) OR EXISTS(SELECT 1 FROM public.cash_sessions s WHERE s.id=session_id AND s.operator_id=auth.uid() AND public.has_any_role(s.company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[])));
CREATE INDEX pdv_events_company_time_idx ON public.pdv_events(company_id,created_at DESC);
CREATE INDEX pdv_events_session_idx ON public.pdv_events(session_id);
CREATE INDEX pdv_events_user_idx ON public.pdv_events(user_id);
CREATE TRIGGER pdv_events_immutable BEFORE UPDATE OR DELETE ON public.pdv_events FOR EACH ROW EXECUTE FUNCTION public.tg_immutable();
ALTER TABLE public.sale_items ADD COLUMN IF NOT EXISTS discount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS surcharge numeric NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.pdv_ring() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN PERFORM realtime.send('{}'::jsonb,'changed','pdv:'||NEW.company_id::text,true); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.pdv_ring() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER pdv_carts_ring AFTER INSERT OR UPDATE ON public.pdv_carts FOR EACH ROW EXECUTE FUNCTION public.pdv_ring();
CREATE TRIGGER pdv_requests_ring AFTER INSERT OR UPDATE ON public.pdv_requests FOR EACH ROW EXECUTE FUNCTION public.pdv_ring();
CREATE POLICY pdv_private_messages ON realtime.messages FOR SELECT TO authenticated USING(
 EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND realtime.topic()='pdv:'||r.company_id::text AND public.has_any_role(r.company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]))
 OR EXISTS(SELECT 1 FROM public.cash_sessions s WHERE realtime.topic()='pdv-session:'||s.id::text AND public.has_any_role(s.company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]) AND (s.operator_id=auth.uid() OR public.pdv_supervisor(s.company_id)))
);
CREATE POLICY pdv_private_presence_write ON realtime.messages FOR INSERT TO authenticated WITH CHECK(EXISTS(SELECT 1 FROM public.cash_sessions s WHERE realtime.topic()='pdv-session:'||s.id::text AND s.operator_id=auth.uid() AND s.status='aberto' AND public.has_any_role(s.company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[])));

CREATE OR REPLACE FUNCTION public.pdv_open(p_register uuid,p_opening numeric,p_operator uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.cash_registers; op uuid:=coalesce(p_operator,auth.uid()); sid uuid;
BEGIN
 SELECT * INTO r FROM public.cash_registers WHERE id=p_register AND active FOR UPDATE;
 IF r.id IS NULL OR NOT public.has_any_role(r.company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]) THEN RAISE EXCEPTION 'Sem permissão para abrir este caixa'; END IF;
 IF op<>auth.uid() AND NOT public.is_owner(r.company_id) THEN RAISE EXCEPTION 'Somente o proprietário pode iniciar sessões de outros operadores'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=op AND ur.company_id=r.company_id AND ur.role IN ('proprietario','gerente_geral','operador_caixa') AND (ur.role='proprietario' OR EXISTS(SELECT 1 FROM public.employees e WHERE e.user_id=op AND e.company_id=r.company_id AND e.active))) THEN RAISE EXCEPTION 'Operador inválido'; END IF;
 IF NOT public.is_owner(r.company_id) AND EXISTS(SELECT 1 FROM public.employees e WHERE e.user_id=op AND e.company_id=r.company_id AND e.store_id IS NOT NULL AND e.store_id<>r.store_id) THEN RAISE EXCEPTION 'Caixa pertence a outra loja'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(op::text,0));
 IF EXISTS(SELECT 1 FROM public.cash_sessions WHERE status='aberto' AND (operator_id=op OR register_id=r.id)) THEN RAISE EXCEPTION 'Operador ou caixa já possui sessão aberta'; END IF;
 IF p_opening IS NULL OR p_opening<0 OR p_opening>999999999 THEN RAISE EXCEPTION 'Fundo de troco inválido'; END IF;
 INSERT INTO public.cash_sessions(company_id,store_id,register_id,operator_id,opening_amount) VALUES(r.company_id,r.store_id,r.id,op,round(p_opening,2)) RETURNING id INTO sid;
 INSERT INTO public.pdv_carts(session_id,company_id,operator_id) VALUES(sid,r.company_id,op);
 INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(r.company_id,sid,auth.uid(),'abertura',jsonb_build_object('valor',round(p_opening,2),'operador',op));
 PERFORM public.write_audit(r.company_id,'open','cash_sessions',sid::text,jsonb_build_object('operator',op,'opening',p_opening));
 RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.pdv_open(uuid,numeric,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pdv_open(uuid,numeric,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.pdv_command(p_session uuid,p_action text,p_payload jsonb DEFAULT '{}',p_revision integer DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.cash_sessions;c public.pdv_carts;cfg public.pdv_settings;pr public.products;item jsonb; arr jsonb;v_qty numeric;v_price numeric;v_sub numeric;v_total numeric;v_paid numeric:=0;v_cash numeric:=0;v_change numeric;v_remaining numeric;pay jsonb;sid uuid;req uuid;super boolean;needs boolean:=false;existing jsonb;v_expected numeric;
BEGIN
 SELECT * INTO s FROM public.cash_sessions WHERE id=p_session FOR UPDATE;
 IF s.id IS NULL OR NOT public.has_any_role(s.company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]) THEN RAISE EXCEPTION 'Sem acesso a este caixa'; END IF;
 super:=public.pdv_supervisor(s.company_id);
 IF s.operator_id<>auth.uid() AND NOT super THEN RAISE EXCEPTION 'Caixa pertence a outro operador'; END IF;
 IF s.status<>'aberto' THEN RAISE EXCEPTION 'Caixa fechado'; END IF;
 INSERT INTO public.pdv_carts(session_id,company_id,operator_id) VALUES(s.id,s.company_id,s.operator_id) ON CONFLICT DO NOTHING;
 SELECT * INTO c FROM public.pdv_carts WHERE session_id=s.id FOR UPDATE;
 IF p_action='sync' THEN RETURN to_jsonb(c); END IF;
 IF p_revision IS NULL OR p_revision<>c.revision THEN RAISE EXCEPTION 'A operação mudou. Confira a tela e tente novamente'; END IF;
 IF p_action='cancel_request' THEN
 UPDATE public.pdv_requests SET status='cancelada',decided_at=now(),decided_by=auth.uid() WHERE session_id=s.id AND status='pendente' AND requested_by=auth.uid();
 RETURN to_jsonb(c);
 END IF;
 IF EXISTS(SELECT 1 FROM public.pdv_requests WHERE session_id=s.id AND status='pendente') THEN RAISE EXCEPTION 'Aguarde a decisão da solicitação pendente'; END IF;
 SELECT * INTO cfg FROM public.pdv_settings WHERE company_id=s.company_id;
 SELECT coalesce(sum(round((x->>'unit_price')::numeric*(x->>'quantity')::numeric,2)-coalesce((x->>'discount')::numeric,0)),0) INTO v_sub FROM jsonb_array_elements(c.items) x;
 IF s.operator_id<>auth.uid() AND p_action NOT IN ('remove','quantity','clear','discount','price','close','surcharge') THEN RAISE EXCEPTION 'Ação exclusiva do operador deste caixa'; END IF;
 IF p_action IN ('remove','quantity','price') THEN
 SELECT x INTO item FROM jsonb_array_elements(c.items) x WHERE x->>'id'=p_payload->>'item_id';
 IF item IS NULL THEN RAISE EXCEPTION 'Item não encontrado'; END IF;
 END IF;
 IF p_action='remove' OR p_action='clear' THEN needs:=NOT super AND coalesce(cfg.require_removal_approval,true);
 ELSIF p_action='quantity' THEN needs:=NOT super AND coalesce(cfg.require_removal_approval,true) AND (p_payload->>'quantity')::numeric<(item->>'quantity')::numeric;
 ELSIF p_action='price' THEN
 IF NOT coalesce(cfg.allow_price_change,true) THEN RAISE EXCEPTION 'Alteração de preço desativada'; END IF;
 needs:=NOT super;
 ELSIF p_action='discount' THEN needs:=NOT super AND (p_payload->>'amount')::numeric>round(v_sub*coalesce(cfg.operator_discount_percent,0)/100,2);
 ELSIF p_action='surcharge' THEN needs:=NOT super;
 END IF;
 IF needs THEN
 IF length(trim(coalesce(p_payload->>'reason','')))<3 THEN RAISE EXCEPTION 'Informe o motivo da solicitação'; END IF;
 INSERT INTO public.pdv_requests(company_id,session_id,sale_token,revision,action,payload,reason,requested_by) VALUES(s.company_id,s.id,c.sale_token,c.revision,p_action,p_payload||jsonb_build_object('item_snapshot',item),p_payload->>'reason',auth.uid()) RETURNING id INTO req;
 INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(s.company_id,s.id,auth.uid(),'solicitacao',jsonb_build_object('request_id',req,'acao',p_action,'payload',p_payload,'item',item));
 RETURN jsonb_build_object('request_id',req);
 END IF;
 CASE p_action
 WHEN 'add' THEN
 SELECT * INTO pr FROM public.products WHERE id=(p_payload->>'product_id')::uuid AND company_id=s.company_id AND active;
 IF pr.id IS NULL THEN RAISE EXCEPTION 'Produto indisponível'; END IF;
 v_qty:=coalesce((p_payload->>'quantity')::numeric,1);
 IF v_qty<=0 OR v_qty>999999 OR (NOT pr.sold_by_weight AND trunc(v_qty)<>v_qty) THEN RAISE EXCEPTION 'Quantidade inválida'; END IF;
 IF jsonb_array_length(c.items)>=500 THEN RAISE EXCEPTION 'Limite de 500 linhas por venda'; END IF;
 SELECT x INTO existing FROM jsonb_array_elements(c.items) x WHERE x->>'product_id'=pr.id::text AND (x->>'unit_price')::numeric=pr.sale_price AND coalesce((x->>'discount')::numeric,0)=0 LIMIT 1;
 IF coalesce(cfg.merge_items,true) AND existing IS NOT NULL THEN
 SELECT jsonb_agg(CASE WHEN x->>'id'=existing->>'id' THEN jsonb_set(x,'{quantity}',to_jsonb((x->>'quantity')::numeric+v_qty)) ELSE x END) INTO arr FROM jsonb_array_elements(c.items) x;
 c.items:=arr;
 ELSE c.items:=c.items||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'product_id',pr.id,'code',pr.internal_code,'description',pr.description,'quantity',v_qty,'unit_price',pr.sale_price,'discount',0,'sold_by_weight',pr.sold_by_weight)); END IF;
 c.stage:='atendimento';c.payments:='[]';
 WHEN 'remove' THEN SELECT coalesce(jsonb_agg(x),'[]') INTO c.items FROM jsonb_array_elements(c.items) x WHERE x->>'id'<>p_payload->>'item_id';c.payments:='[]';
 WHEN 'quantity' THEN
 v_qty:=(p_payload->>'quantity')::numeric;
 IF v_qty IS NULL OR v_qty<=0 OR v_qty>999999 OR (NOT (item->>'sold_by_weight')::boolean AND trunc(v_qty)<>v_qty) THEN RAISE EXCEPTION 'Quantidade inválida'; END IF;
 SELECT jsonb_agg(CASE WHEN x->>'id'=p_payload->>'item_id' THEN jsonb_set(x,'{quantity}',to_jsonb(v_qty)) ELSE x END) INTO c.items FROM jsonb_array_elements(c.items) x;c.payments:='[]';
 WHEN 'price' THEN
 v_price:=round((p_payload->>'amount')::numeric,2);
 IF v_price IS NULL OR v_price<0 OR v_price>99999999 THEN RAISE EXCEPTION 'Preço inválido'; END IF;
 SELECT jsonb_agg(CASE WHEN x->>'id'=p_payload->>'item_id' THEN jsonb_set(x,'{unit_price}',to_jsonb(v_price)) ELSE x END) INTO c.items FROM jsonb_array_elements(c.items) x;c.payments:='[]';
 WHEN 'discount' THEN
 IF (p_payload->>'amount')::numeric IS NULL OR (p_payload->>'amount')::numeric<0 OR (p_payload->>'amount')::numeric>v_sub THEN RAISE EXCEPTION 'Desconto inválido'; END IF;
 c.discount:=round((p_payload->>'amount')::numeric,2);c.payments:='[]';
 WHEN 'surcharge' THEN
 IF (p_payload->>'amount')::numeric IS NULL OR (p_payload->>'amount')::numeric<0 OR (p_payload->>'amount')::numeric>99999999 THEN RAISE EXCEPTION 'Acréscimo inválido'; END IF;
 c.surcharge:=round((p_payload->>'amount')::numeric,2);c.payments:='[]';
 WHEN 'clear' THEN c.items:='[]';c.payments:='[]';c.discount:=0;c.surcharge:=0;c.stage:='aguardando';c.sale_token:=gen_random_uuid();
 WHEN 'stage' THEN
 IF p_payload->>'stage' NOT IN ('pagamento','atendimento') THEN RAISE EXCEPTION 'Etapa inválida'; END IF;
 c.stage:=p_payload->>'stage';
 WHEN 'payments' THEN
 IF jsonb_typeof(p_payload->'payments')<>'array' OR jsonb_array_length(p_payload->'payments')>30 THEN RAISE EXCEPTION 'Pagamentos inválidos'; END IF;
 FOR pay IN SELECT * FROM jsonb_array_elements(p_payload->'payments') LOOP
 IF pay->>'method' NOT IN ('dinheiro','pix_manual','debito_manual','credito_manual','vale_alimentacao','vale_refeicao','outros') OR (pay->>'amount')::numeric IS NULL OR (pay->>'amount')::numeric<=0 OR (pay->>'amount')::numeric>999999999 THEN RAISE EXCEPTION 'Pagamento inválido'; END IF;
 END LOOP;
 c.payments:=p_payload->'payments';c.stage:='pagamento';
 WHEN 'finalize' THEN
 IF jsonb_array_length(c.items)=0 THEN RAISE EXCEPTION 'Venda sem itens'; END IF;
 v_total:=round(v_sub-c.discount+c.surcharge,2);
 IF v_total<0 THEN RAISE EXCEPTION 'Desconto excede o subtotal'; END IF;
 FOR pay IN SELECT * FROM jsonb_array_elements(c.payments) LOOP v_paid:=v_paid+round((pay->>'amount')::numeric,2);IF pay->>'method'='dinheiro' THEN v_cash:=v_cash+round((pay->>'amount')::numeric,2); END IF; END LOOP;
 v_change:=v_paid-v_total;
 IF v_change<0 OR v_change>v_cash THEN RAISE EXCEPTION 'Pagamento insuficiente ou troco sem dinheiro'; END IF;
 INSERT INTO public.sales(company_id,store_id,session_id,operator_id,status,subtotal,discount,surcharge,total,finalized_at,idempotency_key) VALUES(s.company_id,s.store_id,s.id,s.operator_id,'finalizada',v_sub,c.discount,c.surcharge,v_total,now(),'pdv:'||c.sale_token::text) RETURNING id INTO sid;
 FOR item IN SELECT * FROM jsonb_array_elements(c.items) LOOP
 IF NOT EXISTS(SELECT 1 FROM public.products WHERE id=(item->>'product_id')::uuid AND company_id=s.company_id AND active) THEN RAISE EXCEPTION 'Produto não está mais ativo'; END IF;
 INSERT INTO public.sale_items(sale_id,company_id,product_id,description,quantity,unit_price,total,discount) VALUES(sid,s.company_id,(item->>'product_id')::uuid,item->>'description',(item->>'quantity')::numeric,(item->>'unit_price')::numeric,round((item->>'quantity')::numeric*(item->>'unit_price')::numeric,2)-coalesce((item->>'discount')::numeric,0),coalesce((item->>'discount')::numeric,0));
 PERFORM public._apply_stock(s.company_id,s.store_id,(item->>'product_id')::uuid,'venda',-(item->>'quantity')::numeric,'Venda PDV',NULL,sid,'pdv-sale:'||sid::text||':'||(item->>'id'));
 END LOOP;
 v_remaining:=v_change;
 FOR pay IN SELECT * FROM jsonb_array_elements(c.payments) LOOP
 INSERT INTO public.sale_payments(sale_id,company_id,method,amount,change_amount) VALUES(sid,s.company_id,pay->>'method',round((pay->>'amount')::numeric,2),CASE WHEN pay->>'method'='dinheiro' THEN least(v_remaining,round((pay->>'amount')::numeric,2)) ELSE 0 END);
 IF pay->>'method'='dinheiro' THEN v_remaining:=v_remaining-least(v_remaining,round((pay->>'amount')::numeric,2)); END IF;
 END LOOP;
 INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(s.company_id,s.id,auth.uid(),'venda_finalizada',jsonb_build_object('sale_id',sid,'total',v_total));
 PERFORM public.write_audit(s.company_id,'finalize','sales',sid::text,jsonb_build_object('total',v_total,'source','pdv'));
 UPDATE public.pdv_carts SET items='[]',payments='[]',discount=0,surcharge=0,stage='aguardando',sale_token=gen_random_uuid(),revision=revision+1,updated_at=now() WHERE session_id=s.id;
 RETURN jsonb_build_object('sale_id',sid,'total',v_total,'change',v_change);
 WHEN 'close' THEN
 IF s.operator_id<>auth.uid() AND NOT public.is_owner(s.company_id) THEN RAISE EXCEPTION 'Somente o proprietário pode encerrar outro operador'; END IF;
 IF jsonb_array_length(c.items)>0 THEN RAISE EXCEPTION 'Conclua ou cancele a venda atual antes de fechar'; END IF;
 IF (p_payload->>'declared')::numeric IS NULL OR (p_payload->>'declared')::numeric<0 THEN RAISE EXCEPTION 'Valor contado inválido'; END IF;
 v_expected:=public.session_expected_cash(s.id);
 UPDATE public.cash_sessions SET status='fechado',closed_at=now(),declared_amount=round((p_payload->>'declared')::numeric,2),expected_amount=v_expected,difference=round((p_payload->>'declared')::numeric,2)-v_expected WHERE id=s.id;
 c.stage:='fechado';
 INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(s.company_id,s.id,auth.uid(),'fechamento',jsonb_build_object('esperado',v_expected,'declarado',p_payload->'declared'));
 PERFORM public.write_audit(s.company_id,'close','cash_sessions',s.id::text,p_payload);
 WHEN 'cash_in','cash_out' THEN
 IF (p_payload->>'amount')::numeric IS NULL OR (p_payload->>'amount')::numeric<=0 OR length(trim(coalesce(p_payload->>'reason','')))<3 THEN RAISE EXCEPTION 'Informe valor positivo e motivo'; END IF;
 INSERT INTO public.cash_movements(company_id,session_id,type,amount,reason,created_by) VALUES(s.company_id,s.id,CASE WHEN p_action='cash_in' THEN 'suprimento' ELSE 'sangria' END,round((p_payload->>'amount')::numeric,2),p_payload->>'reason',auth.uid());
 ELSE RAISE EXCEPTION 'Ação desconhecida';
 END CASE;
 SELECT coalesce(sum(round((x->>'unit_price')::numeric*(x->>'quantity')::numeric,2)-coalesce((x->>'discount')::numeric,0)),0) INTO v_sub FROM jsonb_array_elements(c.items) x;
 c.discount:=least(c.discount,v_sub);
 IF jsonb_array_length(c.items)=0 AND p_action<>'close' THEN c.stage:='aguardando';c.discount:=0;c.surcharge:=0; END IF;
 UPDATE public.pdv_carts SET items=c.items,payments=c.payments,discount=c.discount,surcharge=c.surcharge,stage=c.stage,sale_token=c.sale_token,revision=revision+1,updated_at=now() WHERE session_id=s.id;
 INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(s.company_id,s.id,auth.uid(),p_action,p_payload||jsonb_build_object('item',item));
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.pdv_command(uuid,text,jsonb,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pdv_command(uuid,text,jsonb,integer) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.pdv_decide(p_request uuid,p_approve boolean,p_note text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.pdv_requests;c public.pdv_carts;res jsonb;
BEGIN
 SELECT * INTO r FROM public.pdv_requests WHERE id=p_request;
 IF r.id IS NULL OR NOT public.pdv_supervisor(r.company_id) THEN RAISE EXCEPTION 'Sem permissão de supervisão'; END IF;
 PERFORM 1 FROM public.cash_sessions WHERE id=r.session_id FOR UPDATE;
 SELECT * INTO c FROM public.pdv_carts WHERE session_id=r.session_id FOR UPDATE;
 SELECT * INTO r FROM public.pdv_requests WHERE id=p_request FOR UPDATE;
 IF r.status<>'pendente' THEN RAISE EXCEPTION 'Solicitação já decidida'; END IF;
 IF p_approve AND (r.sale_token<>c.sale_token OR r.revision<>c.revision) THEN RAISE EXCEPTION 'Solicitação não corresponde mais à venda atual'; END IF;
 UPDATE public.pdv_requests SET status=CASE WHEN p_approve THEN 'utilizada' ELSE 'recusada' END,decided_by=auth.uid(),decided_at=now(),decision_note=p_note WHERE id=r.id;
 IF p_approve THEN res:=public.pdv_command(r.session_id,r.action,r.payload,r.revision); END IF;
 INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(r.company_id,r.session_id,auth.uid(),CASE WHEN p_approve THEN 'aprovacao' ELSE 'recusa' END,jsonb_build_object('request_id',r.id,'acao',r.action,'note',p_note));
 PERFORM public.write_audit(r.company_id,CASE WHEN p_approve THEN 'approve' ELSE 'reject' END,'pdv_requests',r.id::text,jsonb_build_object('session',r.session_id,'sale_token',r.sale_token,'payload',r.payload));
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.pdv_decide(uuid,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pdv_decide(uuid,boolean,text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.pdv_cancel_sale(p_sale uuid,p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.sales;item record;
BEGIN
 SELECT * INTO s FROM public.sales WHERE id=p_sale FOR UPDATE;
 IF s.id IS NULL OR NOT public.pdv_supervisor(s.company_id) THEN RAISE EXCEPTION 'Cancelamento exige gerente ou proprietário'; END IF;
 IF s.status<>'finalizada' OR length(trim(coalesce(p_reason,'')))<3 THEN RAISE EXCEPTION 'Venda inválida ou motivo não informado'; END IF;
 FOR item IN SELECT * FROM public.sale_items WHERE sale_id=s.id LOOP PERFORM public._apply_stock(s.company_id,s.store_id,item.product_id,'cancelamento_venda',item.quantity,p_reason,NULL,s.id,'pdv-cancel:'||item.id::text); END LOOP;
 UPDATE public.sales SET status='cancelada',cancelled_at=now() WHERE id=s.id;
 INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(s.company_id,s.session_id,auth.uid(),'venda_cancelada',jsonb_build_object('sale_id',s.id,'motivo',p_reason));
 PERFORM public.write_audit(s.company_id,'cancel','sales',s.id::text,jsonb_build_object('reason',p_reason));
 PERFORM realtime.send('{}'::jsonb,'changed','pdv:'||s.company_id::text,true);
END $$;
REVOKE ALL ON FUNCTION public.pdv_cancel_sale(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pdv_cancel_sale(uuid,text) TO authenticated,service_role;