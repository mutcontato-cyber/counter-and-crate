ALTER TABLE public.sale_payments ADD COLUMN IF NOT EXISTS payment_transaction_id uuid UNIQUE REFERENCES public.payment_transactions(id);
ALTER TABLE public.payment_terminals ADD COLUMN IF NOT EXISTS logical_number text;

CREATE OR REPLACE FUNCTION public.pdv_cart_provider_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE pay jsonb; t public.payment_transactions; v_sale uuid; v_sp uuid;
BEGIN
 IF NEW.payments IS DISTINCT FROM OLD.payments AND jsonb_typeof(NEW.payments)='array' THEN
  IF (SELECT count(*) FROM jsonb_array_elements(NEW.payments) p WHERE p ? 'transaction_id')<>(SELECT count(DISTINCT p->>'transaction_id') FROM jsonb_array_elements(NEW.payments) p WHERE p ? 'transaction_id') THEN RAISE EXCEPTION 'Transação usada mais de uma vez'; END IF;
  FOR pay IN SELECT * FROM jsonb_array_elements(NEW.payments) LOOP
   IF pay ? 'transaction_id' THEN
    SELECT * INTO t FROM public.payment_transactions WHERE id=(pay->>'transaction_id')::uuid FOR UPDATE;
    IF t.id IS NULL OR t.session_id<>NEW.session_id OR t.sale_token IS DISTINCT FROM NEW.sale_token OR t.status<>'confirmado' OR t.sale_id IS NOT NULL
      OR round(t.amount,2)<>round((pay->>'amount')::numeric,2)
      OR (t.method='debito' AND pay->>'method'<>'debito_manual') OR (t.method IN ('credito','credito_parcelado') AND pay->>'method'<>'credito_manual') OR (t.method='pix' AND pay->>'method'<>'pix_manual')
    THEN RAISE EXCEPTION 'Pagamento da instituição não confirmado para esta venda'; END IF;
   END IF;
  END LOOP;
 END IF;
 -- On finalize the cart resets with a new token; link the confirmed transactions to the sale that was created.
 IF NEW.sale_token IS DISTINCT FROM OLD.sale_token AND jsonb_typeof(OLD.payments)='array' THEN
  SELECT id INTO v_sale FROM public.sales WHERE idempotency_key='pdv:'||OLD.sale_token::text;
  IF v_sale IS NOT NULL THEN
   FOR pay IN SELECT * FROM jsonb_array_elements(OLD.payments) LOOP
    IF pay ? 'transaction_id' THEN
     UPDATE public.payment_transactions SET sale_id=v_sale, updated_at=now() WHERE id=(pay->>'transaction_id')::uuid AND sale_id IS NULL;
     SELECT id INTO v_sp FROM public.sale_payments WHERE sale_id=v_sale AND method=pay->>'method' AND amount=round((pay->>'amount')::numeric,2) AND payment_transaction_id IS NULL LIMIT 1;
     IF v_sp IS NOT NULL THEN UPDATE public.sale_payments SET payment_transaction_id=(pay->>'transaction_id')::uuid WHERE id=v_sp; END IF;
    END IF;
   END LOOP;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.pdv_cart_provider_guard() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS pdv_cart_provider_guard ON public.pdv_carts;
CREATE TRIGGER pdv_cart_provider_guard BEFORE UPDATE ON public.pdv_carts FOR EACH ROW EXECUTE FUNCTION public.pdv_cart_provider_guard();