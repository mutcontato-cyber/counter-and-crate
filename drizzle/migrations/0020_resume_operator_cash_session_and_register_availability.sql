CREATE UNIQUE INDEX IF NOT EXISTS one_open_session_per_operator ON public.cash_sessions(operator_id) WHERE status='aberto';

CREATE OR REPLACE FUNCTION public.pdv_open(p_register uuid, p_opening numeric, p_operator uuid DEFAULT NULL::uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.cash_registers; op uuid:=coalesce(p_operator,auth.uid()); sid uuid;
BEGIN
 SELECT * INTO r FROM public.cash_registers WHERE id=p_register AND active FOR UPDATE;
 IF r.id IS NULL OR NOT public.has_any_role(r.company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]) THEN RAISE EXCEPTION 'Sem permissão para abrir este caixa'; END IF;
 IF op<>auth.uid() AND NOT public.is_owner(r.company_id) THEN RAISE EXCEPTION 'Somente o proprietário pode iniciar sessões de outros operadores'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=op AND ur.company_id=r.company_id AND ur.role IN ('proprietario','gerente_geral','operador_caixa') AND (ur.role='proprietario' OR EXISTS(SELECT 1 FROM public.employees e WHERE e.user_id=op AND e.company_id=r.company_id AND e.active))) THEN RAISE EXCEPTION 'Operador inválido'; END IF;
 IF NOT public.is_owner(r.company_id) AND EXISTS(SELECT 1 FROM public.employees e WHERE e.user_id=op AND e.company_id=r.company_id AND e.store_id IS NOT NULL AND e.store_id<>r.store_id) THEN RAISE EXCEPTION 'Caixa pertence a outra loja'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(op::text,0));
 SELECT id INTO sid FROM public.cash_sessions WHERE status='aberto' AND operator_id=op;
 IF sid IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM public.cash_sessions WHERE id=sid AND company_id=r.company_id) THEN RAISE EXCEPTION 'Você já possui um caixa aberto em outra empresa'; END IF;
   RETURN sid;
 END IF;
 IF EXISTS(SELECT 1 FROM public.cash_sessions WHERE status='aberto' AND register_id=r.id) THEN RAISE EXCEPTION 'Este caixa está ocupado por outro funcionário. Escolha um caixa livre'; END IF;
 IF p_opening IS NULL OR p_opening<0 OR p_opening>999999999 THEN RAISE EXCEPTION 'Fundo de troco inválido'; END IF;
 INSERT INTO public.cash_sessions(company_id,store_id,register_id,operator_id,opening_amount) VALUES(r.company_id,r.store_id,r.id,op,round(p_opening,2)) RETURNING id INTO sid;
 INSERT INTO public.pdv_carts(session_id,company_id,operator_id) VALUES(sid,r.company_id,op);
 INSERT INTO public.pdv_events(company_id,session_id,user_id,action,details) VALUES(r.company_id,sid,auth.uid(),'abertura',jsonb_build_object('valor',round(p_opening,2),'operador',op));
 PERFORM public.write_audit(r.company_id,'open','cash_sessions',sid::text,jsonb_build_object('operator',op,'opening',p_opening));
 RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.pdv_open(uuid,numeric,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pdv_open(uuid,numeric,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.pdv_register_availability(p_company uuid)
RETURNS TABLE(register_id uuid,occupied boolean) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF NOT public.has_any_role(p_company,ARRAY['proprietario','gerente_geral','operador_caixa','fiscal']::public.app_role[]) THEN RAISE EXCEPTION 'Sem permissão para consultar os caixas'; END IF;
 RETURN QUERY SELECT r.id,EXISTS(SELECT 1 FROM public.cash_sessions s WHERE s.register_id=r.id AND s.status='aberto')
 FROM public.cash_registers r WHERE r.company_id=p_company AND r.active
 AND (public.is_owner(p_company) OR NOT EXISTS(SELECT 1 FROM public.employees e WHERE e.company_id=p_company AND e.user_id=auth.uid() AND e.store_id IS NOT NULL AND e.store_id<>r.store_id));
END $$;
REVOKE ALL ON FUNCTION public.pdv_register_availability(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pdv_register_availability(uuid) TO authenticated,service_role;