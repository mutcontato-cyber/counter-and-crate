CREATE OR REPLACE FUNCTION public.fiscal_science_approval(p_company uuid, p_environment text, p_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE approval uuid := gen_random_uuid();
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_owner(p_company) THEN
    RAISE EXCEPTION 'Sem permissão para aprovar ciência da nota' USING ERRCODE='42501';
  END IF;
  IF p_environment IS NULL OR p_environment NOT IN ('teste','producao') OR p_key IS NULL OR p_key !~ '^[0-9]{44}$' OR substring(p_key FROM 21 FOR 2) <> '55' THEN
    RAISE EXCEPTION 'Dados fiscais inválidos' USING ERRCODE='22023';
  END IF;
  PERFORM public.write_audit(p_company,'fiscal_science_approval','fiscal_connector',p_key,jsonb_build_object('environment',p_environment,'approval_id',approval,'event','210210'));
  RETURN approval;
END;
$$;
REVOKE ALL ON FUNCTION public.fiscal_science_approval(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fiscal_science_approval(uuid,text,text) TO authenticated;
COMMENT ON FUNCTION public.fiscal_science_approval(uuid,text,text) IS 'Individual owner approval for Science of Issuance only; no conclusive confirmation or stock movement.';