ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS phone text;
UPDATE public.employees SET phone = split_part(email,'@',1) WHERE email LIKE '%@tel.mutpdv.app' AND phone IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS employees_phone_unique ON public.employees(phone) WHERE phone IS NOT NULL;