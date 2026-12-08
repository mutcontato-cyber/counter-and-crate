CREATE OR REPLACE FUNCTION public.fiscal_manifestation_approval(p_company uuid, p_environment text, p_key text, p_event text, p_justification text DEFAULT '')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE approval uuid := gen_random_uuid(); reason text := btrim(coalesce(p_justification,''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_owner(p_company) THEN
    RAISE EXCEPTION 'Sem permissão para aprovar manifestação da nota' USING ERRCODE='42501';
  END IF;
  IF p_environment IS NULL OR p_environment NOT IN ('teste','producao') OR p_key IS NULL OR p_key !~ '^[0-9]{44}$' OR substring(p_key FROM 21 FOR 2) <> '55' OR p_event IS NULL OR p_event NOT IN ('210220','210240') THEN
    RAISE EXCEPTION 'Dados fiscais inválidos' USING ERRCODE='22023';
  END IF;
  IF (p_event='210240' AND (char_length(reason)<15 OR char_length(reason)>255)) OR (p_event='210220' AND reason<>'') THEN
    RAISE EXCEPTION 'Operação não realizada exige justificativa de 15 a 255 caracteres' USING ERRCODE='22023';
  END IF;
  PERFORM public.write_audit(p_company,'fiscal_manifestation_approval','fiscal_connector',p_key,jsonb_build_object('environment',p_environment,'approval_id',approval,'event',p_event,'justification',reason));
  RETURN approval;
END;
$$;
REVOKE ALL ON FUNCTION public.fiscal_manifestation_approval(uuid,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fiscal_manifestation_approval(uuid,text,text,text,text) TO authenticated,service_role;
COMMENT ON FUNCTION public.fiscal_manifestation_approval(uuid,text,text,text,text) IS 'Individual owner approval for recipient events 210220 and 210240 only; not issuer cancellation and no stock movement.';