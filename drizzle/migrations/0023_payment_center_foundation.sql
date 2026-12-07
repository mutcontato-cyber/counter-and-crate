CREATE TABLE public.payment_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id),
 provider text NOT NULL CHECK (provider IN ('mercadopago','pagbank','stone','cielo','rede','getnet','asaas','pagarme','efi','outro')),
 display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 2 AND 80),
 account_label text, environment text NOT NULL DEFAULT 'teste' CHECK (environment IN ('teste','producao')),
 methods text[] NOT NULL DEFAULT '{}' CHECK (methods <@ ARRAY['pix','debito','credito','credito_parcelado','tef','link']::text[]),
 receiving_account text, status text NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando','conectado','erro','credenciais_invalidas','desconectado')),
 status_detail text, verified_at timestamptz, active boolean NOT NULL DEFAULT false, is_default boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX payment_accounts_one_default ON public.payment_accounts(company_id) WHERE is_default;
CREATE INDEX payment_accounts_company_idx ON public.payment_accounts(company_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_accounts TO authenticated; GRANT ALL ON public.payment_accounts TO service_role;
ALTER TABLE public.payment_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY pay_accounts_read ON public.payment_accounts FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY pay_accounts_insert ON public.payment_accounts FOR INSERT TO authenticated WITH CHECK (public.is_owner(company_id) AND status='aguardando' AND verified_at IS NULL AND NOT active);
CREATE POLICY pay_accounts_update ON public.payment_accounts FOR UPDATE TO authenticated USING (public.is_owner(company_id)) WITH CHECK (public.is_owner(company_id));
CREATE POLICY pay_accounts_delete ON public.payment_accounts FOR DELETE TO authenticated USING (public.is_owner(company_id));
CREATE OR REPLACE FUNCTION public.guard_payment_account() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
 IF current_user IN ('authenticated','anon') THEN
  IF TG_OP='UPDATE' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.verified_at IS DISTINCT FROM OLD.verified_at OR NEW.status_detail IS DISTINCT FROM OLD.status_detail OR NEW.company_id<>OLD.company_id OR NEW.provider<>OLD.provider) THEN
   IF NOT (NEW.status='desconectado' AND NEW.verified_at IS NULL AND NOT NEW.active AND NEW.company_id=OLD.company_id AND NEW.provider=OLD.provider) THEN RAISE EXCEPTION 'O status da conexão é definido somente pela verificação da instituição'; END IF;
  END IF;
  IF NEW.active AND NEW.status<>'conectado' THEN RAISE EXCEPTION 'Ative somente instituições conectadas e verificadas'; END IF;
  IF NEW.is_default AND NOT NEW.active THEN RAISE EXCEPTION 'A instituição padrão precisa estar ativa'; END IF;
 END IF;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER payment_account_guard BEFORE INSERT OR UPDATE ON public.payment_accounts FOR EACH ROW EXECUTE FUNCTION public.guard_payment_account();

CREATE TABLE public.payment_fees (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id), account_id uuid NOT NULL REFERENCES public.payment_accounts(id) ON DELETE CASCADE,
 method text NOT NULL CHECK (method IN ('pix','debito','credito','credito_parcelado','tef','link')), installments integer NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 24),
 percent numeric NOT NULL CHECK (percent BETWEEN 0 AND 100), fixed_amount numeric NOT NULL DEFAULT 0 CHECK (fixed_amount BETWEEN 0 AND 100000),
 settlement_days integer NOT NULL DEFAULT 0 CHECK (settlement_days BETWEEN 0 AND 365), anticipation_percent numeric CHECK (anticipation_percent BETWEEN 0 AND 100),
 source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','provedor')), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(account_id,method,installments)
);
CREATE INDEX payment_fees_company_idx ON public.payment_fees(company_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_fees TO authenticated; GRANT ALL ON public.payment_fees TO service_role;
ALTER TABLE public.payment_fees ENABLE ROW LEVEL SECURITY;
CREATE POLICY pay_fees_read ON public.payment_fees FOR SELECT TO authenticated USING (public.has_any_role(company_id,ARRAY['proprietario','gerente_geral','fiscal','financeiro','contador']::public.app_role[]));
CREATE POLICY pay_fees_write ON public.payment_fees FOR ALL TO authenticated USING (public.is_owner(company_id)) WITH CHECK (public.is_owner(company_id) AND source='manual' AND EXISTS (SELECT 1 FROM public.payment_accounts a WHERE a.id=account_id AND a.company_id=payment_fees.company_id));

CREATE TABLE public.payment_operator_access (
 account_id uuid NOT NULL REFERENCES public.payment_accounts(id) ON DELETE CASCADE, company_id uuid NOT NULL REFERENCES public.companies(id), user_id uuid NOT NULL, PRIMARY KEY(account_id,user_id)
);
CREATE INDEX payment_operator_access_company_idx ON public.payment_operator_access(company_id);
GRANT SELECT, INSERT, DELETE ON public.payment_operator_access TO authenticated; GRANT ALL ON public.payment_operator_access TO service_role;
ALTER TABLE public.payment_operator_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY pay_access_read ON public.payment_operator_access FOR SELECT TO authenticated USING (public.is_owner(company_id) OR user_id=auth.uid());
CREATE POLICY pay_access_write ON public.payment_operator_access FOR INSERT TO authenticated WITH CHECK (public.is_owner(company_id) AND EXISTS (SELECT 1 FROM public.payment_accounts a WHERE a.id=account_id AND a.company_id=payment_operator_access.company_id) AND EXISTS (SELECT 1 FROM public.employees e WHERE e.user_id=payment_operator_access.user_id AND e.company_id=payment_operator_access.company_id));
CREATE POLICY pay_access_delete ON public.payment_operator_access FOR DELETE TO authenticated USING (public.is_owner(company_id));

CREATE TABLE public.payment_transactions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id), account_id uuid NOT NULL REFERENCES public.payment_accounts(id),
 sale_id uuid REFERENCES public.sales(id), session_id uuid REFERENCES public.cash_sessions(id), operator_id uuid NOT NULL, sale_token uuid,
 method text NOT NULL, installments integer NOT NULL DEFAULT 1, amount numeric NOT NULL CHECK (amount>0), fee_amount numeric, net_amount numeric,
 provider_reference text, idempotency_key text NOT NULL UNIQUE, terminal_id text,
 status text NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando','confirmado','expirado','recusado','cancelado','estornado','erro')),
 environment text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), confirmed_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_tx_company_idx ON public.payment_transactions(company_id,created_at DESC);
CREATE INDEX payment_tx_account_idx ON public.payment_transactions(account_id); CREATE INDEX payment_tx_sale_idx ON public.payment_transactions(sale_id); CREATE INDEX payment_tx_session_idx ON public.payment_transactions(session_id);
GRANT SELECT ON public.payment_transactions TO authenticated; GRANT ALL ON public.payment_transactions TO service_role;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY pay_tx_read ON public.payment_transactions FOR SELECT TO authenticated USING (public.has_any_role(company_id,ARRAY['proprietario','gerente_geral','fiscal','financeiro','contador']::public.app_role[]) OR operator_id=auth.uid());

CREATE TABLE public.payment_settlements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id), account_id uuid NOT NULL REFERENCES public.payment_accounts(id),
 transaction_id uuid REFERENCES public.payment_transactions(id), gross_amount numeric NOT NULL, fee_amount numeric NOT NULL DEFAULT 0, net_amount numeric NOT NULL,
 expected_date date, settled_date date, destination text,
 status text NOT NULL DEFAULT 'processando' CHECK (status IN ('processando','aguardando','liquidado','atrasado','falha','estornado')),
 provider_reference text, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_settlements_company_idx ON public.payment_settlements(company_id,expected_date); CREATE INDEX payment_settlements_account_idx ON public.payment_settlements(account_id); CREATE INDEX payment_settlements_tx_idx ON public.payment_settlements(transaction_id);
GRANT SELECT ON public.payment_settlements TO authenticated; GRANT ALL ON public.payment_settlements TO service_role;
ALTER TABLE public.payment_settlements ENABLE ROW LEVEL SECURITY;
CREATE POLICY pay_settle_read ON public.payment_settlements FOR SELECT TO authenticated USING (public.has_any_role(company_id,ARRAY['proprietario','gerente_geral','fiscal','financeiro','contador']::public.app_role[]));