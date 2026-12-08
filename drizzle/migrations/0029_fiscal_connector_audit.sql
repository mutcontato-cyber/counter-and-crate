CREATE OR REPLACE FUNCTION public.fiscal_connector_audit(p_company uuid, p_action text, p_environment text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_owner(p_company) THEN
    RAISE EXCEPTION 'Sem permissão para registrar a operação fiscal' USING ERRCODE = '42501';
  END IF;
  IF p_action IS NULL OR p_action NOT IN ('certificate', 'delete') OR p_environment IS NULL OR p_environment NOT IN ('teste', 'producao') THEN
    RAISE EXCEPTION 'Operação fiscal inválida' USING ERRCODE = '22023';
  END IF;
  PERFORM public.write_audit(p_company, 'fiscal_' || p_action, 'fiscal_connector', NULL, jsonb_build_object('environment', p_environment));
END;
$$;
REVOKE ALL ON FUNCTION public.fiscal_connector_audit(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fiscal_connector_audit(uuid, text, text) TO authenticated;
COMMENT ON FUNCTION public.fiscal_connector_audit(uuid, text, text) IS 'Owner-scoped fiscal connector audit; accepts only action and environment, never A1 or passwords.';