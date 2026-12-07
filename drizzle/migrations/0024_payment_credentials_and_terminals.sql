CREATE TABLE public.payment_credentials (
 account_id uuid PRIMARY KEY REFERENCES public.payment_accounts(id) ON DELETE CASCADE,
 company_id uuid NOT NULL REFERENCES public.companies(id),
 client_id text NOT NULL, access_token text NOT NULL, merchant_code text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.payment_credentials TO service_role;
ALTER TABLE public.payment_credentials ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.payment_terminals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL REFERENCES public.companies(id),
 account_id uuid NOT NULL REFERENCES public.payment_accounts(id) ON DELETE CASCADE,
 serial_number text NOT NULL CHECK (length(trim(serial_number)) BETWEEN 3 AND 60),
 label text CHECK (label IS NULL OR length(label) <= 60),
 model text, source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','provedor')),
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(account_id, serial_number)
);
CREATE INDEX payment_terminals_company_idx ON public.payment_terminals(company_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_terminals TO authenticated; GRANT ALL ON public.payment_terminals TO service_role;
ALTER TABLE public.payment_terminals ENABLE ROW LEVEL SECURITY;
CREATE POLICY pay_term_read ON public.payment_terminals FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY pay_term_write ON public.payment_terminals FOR ALL TO authenticated USING (public.is_owner(company_id))
 WITH CHECK (public.is_owner(company_id) AND source='manual' AND EXISTS (SELECT 1 FROM public.payment_accounts a WHERE a.id=account_id AND a.company_id=payment_terminals.company_id));