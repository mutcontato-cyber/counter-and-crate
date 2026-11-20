CREATE TABLE public.recurring_expenses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id), name text NOT NULL, monthly_amount numeric(14,2) NOT NULL CHECK(monthly_amount >= 0), active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recurring_expenses TO authenticated;
GRANT ALL ON public.recurring_expenses TO service_role;
ALTER TABLE public.recurring_expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY owner_expenses ON public.recurring_expenses FOR ALL TO authenticated USING(public.is_owner(company_id)) WITH CHECK(public.is_owner(company_id));
ALTER TABLE public.products ADD COLUMN pricing_tax_percent numeric(7,4) NOT NULL DEFAULT 0 CHECK(pricing_tax_percent >= 0 AND pricing_tax_percent <= 100), ADD COLUMN expected_monthly_units numeric(14,3) NULL CHECK(expected_monthly_units > 0);