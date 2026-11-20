CREATE TABLE public.company_finance_settings (company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE, default_tax_percent numeric(7,4) NOT NULL DEFAULT 0 CHECK (default_tax_percent >= 0 AND default_tax_percent < 100), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.company_finance_settings TO authenticated;
GRANT ALL ON public.company_finance_settings TO service_role;
ALTER TABLE public.company_finance_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY owner_finance_settings ON public.company_finance_settings FOR ALL TO authenticated USING (public.is_owner(company_id)) WITH CHECK (public.is_owner(company_id));
ALTER TABLE public.products ADD COLUMN uses_default_tax boolean NOT NULL DEFAULT true;
UPDATE public.products SET uses_default_tax = (pricing_tax_percent = 0);