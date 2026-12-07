ALTER TABLE public.pdv_carts ADD COLUMN last_seen_at timestamptz;
CREATE OR REPLACE FUNCTION public.pdv_heartbeat(p_session uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN UPDATE public.pdv_carts c SET last_seen_at=now() WHERE c.session_id=p_session AND c.operator_id=auth.uid() AND public.has_any_role(c.company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]) AND EXISTS(SELECT 1 FROM public.cash_sessions s WHERE s.id=c.session_id AND s.status='aberto'); END $$;
REVOKE ALL ON FUNCTION public.pdv_heartbeat(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pdv_heartbeat(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.pdv_session_summary(p_session uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.cash_sessions;payments jsonb;total numeric;
BEGIN
 SELECT * INTO s FROM public.cash_sessions WHERE id=p_session;
 IF s.id IS NULL OR NOT public.has_any_role(s.company_id,ARRAY['proprietario','gerente_geral','operador_caixa']::public.app_role[]) OR (s.operator_id<>auth.uid() AND NOT public.pdv_supervisor(s.company_id)) THEN RAISE EXCEPTION 'Sem acesso a esta sessão'; END IF;
 SELECT coalesce(jsonb_object_agg(method,amount),'{}') INTO payments FROM(SELECT p.method,sum(p.amount-p.change_amount) amount FROM public.sale_payments p JOIN public.sales v ON v.id=p.sale_id WHERE v.session_id=s.id AND v.status='finalizada' GROUP BY p.method) q;
 SELECT coalesce(sum(v.total),0) INTO total FROM public.sales v WHERE v.session_id=s.id AND v.status='finalizada';
 RETURN jsonb_build_object('payments',payments,'sales_total',total,'expected',public.session_expected_cash(s.id),'opening',s.opening_amount);
END $$;
REVOKE ALL ON FUNCTION public.pdv_session_summary(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pdv_session_summary(uuid) TO authenticated,service_role;