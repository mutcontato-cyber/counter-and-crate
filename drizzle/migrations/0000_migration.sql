
-- ===== ENUMS =====
create type public.app_role as enum ('proprietario','gerente_geral','operador_caixa','estoquista','conferente','comprador','financeiro','contador');
create type public.movement_type as enum ('entrada','saida','perda','ajuste','venda','cancelamento_venda','inventario');
create type public.auth_type as enum ('desconto','cancelamento_venda','ajuste_estoque','baixa_mercadoria','divergencia_inventario','alteracao_preco','outro');
create type public.auth_status as enum ('pendente','aprovada','recusada','utilizada','cancelada');

-- ===== CORE TABLES =====
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  cnpj text,
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  code text,
  address text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, company_id, role)
);
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null unique,
  store_id uuid references public.stores(id),
  name text not null,
  email text not null,
  internal_code text,
  job_title text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  parent_id uuid references public.categories(id),
  unique (company_id, name)
);
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  cnpj text,
  contact_name text,
  phone text,
  email text,
  payment_terms_days int not null default 0 check (payment_terms_days >= 0),
  active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  internal_code text not null,
  barcode text,
  description text not null,
  brand text,
  category_id uuid references public.categories(id),
  subcategory text,
  supplier_id uuid references public.suppliers(id),
  purchase_unit text not null default 'UN',
  sale_unit text not null default 'UN',
  conversion_factor numeric(12,4) not null default 1 check (conversion_factor > 0),
  sale_price numeric(12,2) not null default 0 check (sale_price >= 0),
  min_stock numeric(12,3) not null default 0 check (min_stock >= 0),
  sold_by_weight boolean not null default false,
  active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, internal_code),
  unique (company_id, barcode)
);
create table public.product_costs (
  product_id uuid primary key references public.products(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  cost numeric(12,4) not null default 0 check (cost >= 0),
  updated_at timestamptz not null default now()
);
create table public.stock_levels (
  product_id uuid not null references public.products(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  quantity numeric(14,3) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (product_id, store_id)
);
create table public.authorization_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid references public.stores(id),
  type public.auth_type not null,
  status public.auth_status not null default 'pendente',
  payload jsonb not null default '{}'::jsonb,
  amount numeric(14,3),
  reason text not null check (length(trim(reason)) >= 3),
  requested_by uuid not null,
  requested_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  used_at timestamptz
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id),
  product_id uuid not null references public.products(id),
  type public.movement_type not null,
  quantity numeric(14,3) not null check (quantity <> 0),
  balance_after numeric(14,3) not null,
  reason text,
  authorization_id uuid references public.authorization_requests(id),
  reference_id uuid,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  idempotency_key text unique
);
create table public.inventory_counts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id),
  name text not null,
  status text not null default 'aberta' check (status in ('aberta','enviada','aprovada','recusada')),
  authorization_id uuid references public.authorization_requests(id),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  submitted_at timestamptz
);
create table public.inventory_count_items (
  id uuid primary key default gen_random_uuid(),
  count_id uuid not null references public.inventory_counts(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id),
  counted_qty numeric(14,3) not null check (counted_qty >= 0),
  expected_qty numeric(14,3),
  counted_by uuid not null,
  counted_at timestamptz not null default now(),
  unique (count_id, product_id)
);
create table public.cash_registers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id),
  name text not null,
  active boolean not null default true
);
create table public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id),
  register_id uuid not null references public.cash_registers(id),
  operator_id uuid not null,
  status text not null default 'aberto' check (status in ('aberto','fechado')),
  opening_amount numeric(12,2) not null check (opening_amount >= 0),
  opened_at timestamptz not null default now(),
  declared_amount numeric(12,2),
  expected_amount numeric(12,2),
  difference numeric(12,2),
  closed_at timestamptz
);
create unique index one_open_session_per_register on public.cash_sessions(register_id) where status = 'aberto';
create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  session_id uuid not null references public.cash_sessions(id),
  type text not null check (type in ('sangria','suprimento')),
  amount numeric(12,2) not null check (amount > 0),
  reason text,
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id),
  session_id uuid not null references public.cash_sessions(id),
  operator_id uuid not null,
  status text not null check (status in ('suspensa','retomada','finalizada','cancelada')),
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  discount_authorization_id uuid references public.authorization_requests(id),
  created_at timestamptz not null default now(),
  finalized_at timestamptz,
  cancelled_at timestamptz,
  idempotency_key text unique
);
create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id),
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null,
  total numeric(12,2) not null
);
create table public.sale_payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  method text not null check (method in ('dinheiro','pix_manual','debito_manual','credito_manual')),
  amount numeric(12,2) not null check (amount > 0),
  change_amount numeric(12,2) not null default 0
);
create table public.audit_log (
  id bigserial primary key,
  company_id uuid,
  user_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

-- ===== GRANTS =====
grant select, insert, update, delete on public.companies, public.stores, public.employees, public.categories, public.suppliers, public.products, public.product_costs, public.cash_registers, public.inventory_count_items to authenticated;
grant select on public.user_roles, public.stock_levels, public.stock_movements, public.authorization_requests, public.inventory_counts, public.cash_sessions, public.cash_movements, public.sales, public.sale_items, public.sale_payments, public.audit_log to authenticated;
grant all on public.companies, public.stores, public.user_roles, public.employees, public.categories, public.suppliers, public.products, public.product_costs, public.stock_levels, public.authorization_requests, public.stock_movements, public.inventory_counts, public.inventory_count_items, public.cash_registers, public.cash_sessions, public.cash_movements, public.sales, public.sale_items, public.sale_payments, public.audit_log to service_role;
grant usage, select on sequence public.audit_log_id_seq to service_role;

-- ===== HELPERS =====
create or replace function public.has_role(_user_id uuid, _company uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles r
    where r.user_id = _user_id and r.company_id = _company and r.role = _role
    and (r.role = 'proprietario' or exists (select 1 from public.employees e where e.user_id = _user_id and e.company_id = _company and e.active)))
$$;
create or replace function public.has_any_role(_company uuid, _roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles r
    where r.user_id = auth.uid() and r.company_id = _company and r.role = any(_roles)
    and (r.role = 'proprietario' or exists (select 1 from public.employees e where e.user_id = auth.uid() and e.company_id = _company and e.active)))
$$;
create or replace function public.is_owner(_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), _company, 'proprietario')
$$;
create or replace function public.is_member(_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_owner(_company) or exists (select 1 from public.employees e where e.user_id = auth.uid() and e.company_id = _company and e.active)
$$;
create or replace function public.can_see_finance(_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(_company, array['proprietario','gerente_geral','financeiro','contador']::public.app_role[])
$$;
create or replace function public.write_audit(_company uuid, _action text, _entity text, _entity_id text, _details jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log(company_id, user_id, action, entity, entity_id, details) values (_company, auth.uid(), _action, _entity, _entity_id, _details)
$$;
revoke execute on function public.write_audit(uuid,text,text,text,jsonb) from public, anon, authenticated;

-- ===== RLS =====
alter table public.companies enable row level security;
alter table public.stores enable row level security;
alter table public.user_roles enable row level security;
alter table public.employees enable row level security;
alter table public.categories enable row level security;
alter table public.suppliers enable row level security;
alter table public.products enable row level security;
alter table public.product_costs enable row level security;
alter table public.stock_levels enable row level security;
alter table public.authorization_requests enable row level security;
alter table public.stock_movements enable row level security;
alter table public.inventory_counts enable row level security;
alter table public.inventory_count_items enable row level security;
alter table public.cash_registers enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.cash_movements enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.sale_payments enable row level security;
alter table public.audit_log enable row level security;

create policy "members read company" on public.companies for select to authenticated using (public.is_member(id));
create policy "owner updates company" on public.companies for update to authenticated using (public.is_owner(id)) with check (public.is_owner(id));

create policy "members read stores" on public.stores for select to authenticated using (public.is_member(company_id));
create policy "owner insert stores" on public.stores for insert to authenticated with check (public.is_owner(company_id));
create policy "owner update stores" on public.stores for update to authenticated using (public.is_owner(company_id)) with check (public.is_owner(company_id));

create policy "read own or owner roles" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.is_owner(company_id));

create policy "members read employees" on public.employees for select to authenticated using (public.is_member(company_id) or user_id = auth.uid());
create policy "owner update employees" on public.employees for update to authenticated using (public.is_owner(company_id)) with check (public.is_owner(company_id));

create policy "members read categories" on public.categories for select to authenticated using (public.is_member(company_id));
create policy "owner write categories" on public.categories for insert to authenticated with check (public.is_owner(company_id));
create policy "owner update categories" on public.categories for update to authenticated using (public.is_owner(company_id)) with check (public.is_owner(company_id));

create policy "members read suppliers" on public.suppliers for select to authenticated using (public.is_member(company_id));
create policy "buyers insert suppliers" on public.suppliers for insert to authenticated with check (public.has_any_role(company_id, array['proprietario','comprador']::public.app_role[]));
create policy "owner update suppliers" on public.suppliers for update to authenticated using (public.is_owner(company_id)) with check (public.is_owner(company_id));

create policy "members read products" on public.products for select to authenticated using (public.is_member(company_id));
create policy "owner insert products" on public.products for insert to authenticated with check (public.is_owner(company_id));
create policy "owner update products" on public.products for update to authenticated using (public.is_owner(company_id)) with check (public.is_owner(company_id));

create policy "owner read costs" on public.product_costs for select to authenticated using (public.is_owner(company_id));
create policy "owner insert costs" on public.product_costs for insert to authenticated with check (public.is_owner(company_id));
create policy "owner update costs" on public.product_costs for update to authenticated using (public.is_owner(company_id)) with check (public.is_owner(company_id));

create policy "members read stock" on public.stock_levels for select to authenticated using (public.is_member(company_id));
create policy "members read movements" on public.stock_movements for select to authenticated using (public.is_member(company_id));

create policy "read own or owner auth" on public.authorization_requests for select to authenticated using (requested_by = auth.uid() or public.is_owner(company_id));

create policy "members read counts" on public.inventory_counts for select to authenticated using (public.is_member(company_id));
create policy "members read count items" on public.inventory_count_items for select to authenticated using (public.is_member(company_id));

create policy "members read registers" on public.cash_registers for select to authenticated using (public.is_member(company_id));
create policy "owner insert registers" on public.cash_registers for insert to authenticated with check (public.is_owner(company_id));
create policy "owner update registers" on public.cash_registers for update to authenticated using (public.is_owner(company_id)) with check (public.is_owner(company_id));

create policy "read own or finance sessions" on public.cash_sessions for select to authenticated using (operator_id = auth.uid() or public.can_see_finance(company_id));
create policy "read own or finance cash mov" on public.cash_movements for select to authenticated using (created_by = auth.uid() or public.can_see_finance(company_id));
create policy "read own or finance sales" on public.sales for select to authenticated using (operator_id = auth.uid() or public.can_see_finance(company_id));
create policy "read sale items" on public.sale_items for select to authenticated using (exists (select 1 from public.sales s where s.id = sale_id and (s.operator_id = auth.uid() or public.can_see_finance(s.company_id))));
create policy "read sale payments" on public.sale_payments for select to authenticated using (exists (select 1 from public.sales s where s.id = sale_id and (s.operator_id = auth.uid() or public.can_see_finance(s.company_id))));

create policy "owner reads audit" on public.audit_log for select to authenticated using (public.is_owner(company_id));

-- ===== AUDIT TRIGGER =====
create or replace function public.tg_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_company uuid; v_id text; v_new jsonb; v_old jsonb;
begin
  v_new := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_company := coalesce((v_new->>'company_id')::uuid, (v_old->>'company_id')::uuid, (v_new->>'id')::uuid);
  v_id := coalesce(v_new->>'id', v_old->>'id', v_new->>'product_id', v_old->>'product_id');
  insert into public.audit_log(company_id, user_id, action, entity, entity_id, details)
  values (v_company, auth.uid(), lower(tg_op), tg_table_name, v_id, jsonb_build_object('old', v_old, 'new', v_new));
  return coalesce(new, old);
end $$;
create trigger audit_companies after insert or update or delete on public.companies for each row execute function public.tg_audit();
create trigger audit_stores after insert or update or delete on public.stores for each row execute function public.tg_audit();
create trigger audit_employees after insert or update or delete on public.employees for each row execute function public.tg_audit();
create trigger audit_user_roles after insert or update or delete on public.user_roles for each row execute function public.tg_audit();
create trigger audit_suppliers after insert or update or delete on public.suppliers for each row execute function public.tg_audit();
create trigger audit_products after insert or update or delete on public.products for each row execute function public.tg_audit();
create trigger audit_costs after insert or update or delete on public.product_costs for each row execute function public.tg_audit();
create trigger audit_registers after insert or update or delete on public.cash_registers for each row execute function public.tg_audit();

-- block owner from removing own owner role / editing closed sessions etc
create or replace function public.tg_block_closed_session()
returns trigger language plpgsql as $$
begin
  if old.status = 'fechado' then raise exception 'Caixa fechado não pode ser alterado'; end if;
  return new;
end $$;
create trigger block_closed_session before update or delete on public.cash_sessions for each row execute function public.tg_block_closed_session();

create or replace function public.tg_immutable()
returns trigger language plpgsql as $$
begin raise exception 'Registro histórico não pode ser alterado ou excluído'; end $$;
create trigger immutable_movements before update or delete on public.stock_movements for each row execute function public.tg_immutable();
create trigger immutable_audit before update or delete on public.audit_log for each row execute function public.tg_immutable();
create trigger immutable_cash_mov before update or delete on public.cash_movements for each row execute function public.tg_immutable();

-- auto create stock levels for new products in all stores, and for new stores
create or replace function public.tg_product_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.stock_levels(product_id, store_id, company_id)
  select new.id, s.id, new.company_id from public.stores s where s.company_id = new.company_id on conflict do nothing;
  return new;
end $$;
create trigger product_stock after insert on public.products for each row execute function public.tg_product_stock();
create or replace function public.tg_store_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.stock_levels(product_id, store_id, company_id)
  select p.id, new.id, new.company_id from public.products p where p.company_id = new.company_id on conflict do nothing;
  insert into public.cash_registers(company_id, store_id, name) values (new.company_id, new.id, 'Caixa 01');
  return new;
end $$;
create trigger store_stock after insert on public.stores for each row execute function public.tg_store_stock();

-- ===== RPCs =====
create or replace function public.my_context()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object(
      'company_id', c.id, 'company_name', c.name,
      'roles', (select jsonb_agg(r.role) from public.user_roles r where r.user_id = auth.uid() and r.company_id = c.id),
      'employee', (select to_jsonb(e) from public.employees e where e.user_id = auth.uid() and e.company_id = c.id),
      'active', public.is_member(c.id))
    from public.companies c
    where exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.company_id = c.id)
    limit 1), '{}'::jsonb)
$$;

create or replace function public.create_company(p_name text, p_cnpj text, p_store_name text, p_owner_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_company uuid; v_store uuid; v_email text;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if exists (select 1 from public.user_roles where user_id = auth.uid()) then raise exception 'Usuário já pertence a uma empresa'; end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into public.companies(name, cnpj, created_by) values (trim(p_name), nullif(trim(p_cnpj),''), auth.uid()) returning id into v_company;
  insert into public.user_roles(user_id, company_id, role) values (auth.uid(), v_company, 'proprietario');
  insert into public.stores(company_id, name, code) values (v_company, trim(p_store_name), '001') returning id into v_store;
  insert into public.employees(company_id, user_id, store_id, name, email, internal_code, job_title)
  values (v_company, auth.uid(), v_store, coalesce(nullif(trim(p_owner_name),''), v_email), v_email, '0001', 'Proprietário');
  return v_company;
end $$;

-- internal: apply a stock delta atomically
create or replace function public._apply_stock(p_company uuid, p_store uuid, p_product uuid, p_type public.movement_type, p_qty numeric, p_reason text, p_auth uuid, p_ref uuid, p_idem text)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_bal numeric;
begin
  if p_idem is not null and exists (select 1 from public.stock_movements where idempotency_key = p_idem) then
    select balance_after into v_bal from public.stock_movements where idempotency_key = p_idem; return v_bal;
  end if;
  if not exists (select 1 from public.products where id = p_product and company_id = p_company) then raise exception 'Produto inválido'; end if;
  if not exists (select 1 from public.stores where id = p_store and company_id = p_company) then raise exception 'Loja inválida'; end if;
  insert into public.stock_levels(product_id, store_id, company_id, quantity) values (p_product, p_store, p_company, 0) on conflict do nothing;
  update public.stock_levels set quantity = quantity + p_qty, updated_at = now()
    where product_id = p_product and store_id = p_store returning quantity into v_bal;
  insert into public.stock_movements(company_id, store_id, product_id, type, quantity, balance_after, reason, authorization_id, reference_id, created_by, idempotency_key)
  values (p_company, p_store, p_product, p_type, p_qty, v_bal, p_reason, p_auth, p_ref, auth.uid(), p_idem);
  return v_bal;
end $$;
revoke execute on function public._apply_stock(uuid,uuid,uuid,public.movement_type,numeric,text,uuid,uuid,text) from public, anon, authenticated;

create or replace function public.register_stock_entry(p_store uuid, p_product uuid, p_qty numeric, p_reason text, p_idem text)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_company uuid;
begin
  select company_id into v_company from public.stores where id = p_store;
  if v_company is null then raise exception 'Loja inválida'; end if;
  if not public.has_any_role(v_company, array['proprietario','gerente_geral','comprador','conferente','estoquista']::public.app_role[]) then raise exception 'Sem permissão para registrar entrada'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Quantidade deve ser positiva'; end if;
  return public._apply_stock(v_company, p_store, p_product, 'entrada', p_qty, p_reason, null, null, p_idem);
end $$;

-- owner direct adjustment (owner is the authorizer)
create or replace function public.owner_stock_adjustment(p_store uuid, p_product uuid, p_type public.movement_type, p_qty numeric, p_reason text, p_idem text)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_company uuid; v_auth uuid; v_q numeric;
begin
  select company_id into v_company from public.stores where id = p_store;
  if not public.is_owner(v_company) then raise exception 'Somente o proprietário pode ajustar estoque diretamente'; end if;
  if p_type not in ('saida','perda','ajuste') then raise exception 'Tipo inválido'; end if;
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'Informe o motivo'; end if;
  v_q := case when p_type = 'ajuste' then p_qty else -abs(p_qty) end;
  if v_q = 0 then raise exception 'Quantidade inválida'; end if;
  insert into public.authorization_requests(company_id, store_id, type, status, payload, amount, reason, requested_by, decided_by, decided_at, used_at, decision_note)
  values (v_company, p_store, case when p_type='perda' then 'baixa_mercadoria' else 'ajuste_estoque' end, 'utilizada',
    jsonb_build_object('product_id', p_product, 'quantity', v_q, 'movement_type', p_type), v_q, p_reason, auth.uid(), auth.uid(), now(), now(), 'Executado pelo proprietário')
  returning id into v_auth;
  return public._apply_stock(v_company, p_store, p_product, p_type, v_q, p_reason, v_auth, null, p_idem);
end $$;

create or replace function public.request_authorization(p_store uuid, p_type public.auth_type, p_payload jsonb, p_amount numeric, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_company uuid; v_id uuid;
begin
  select company_id into v_company from public.stores where id = p_store;
  if v_company is null or not public.is_member(v_company) then raise exception 'Sem acesso'; end if;
  if p_type = 'divergencia_inventario' then raise exception 'Use o envio do inventário'; end if;
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'Informe o motivo'; end if;
  insert into public.authorization_requests(company_id, store_id, type, payload, amount, reason, requested_by)
  values (v_company, p_store, p_type, coalesce(p_payload,'{}'::jsonb), p_amount, trim(p_reason), auth.uid()) returning id into v_id;
  perform public.write_audit(v_company, 'request', 'authorization_requests', v_id::text, jsonb_build_object('type', p_type, 'amount', p_amount));
  return v_id;
end $$;

create or replace function public.decide_authorization(p_id uuid, p_approve boolean, p_note text)
returns public.auth_status language plpgsql security definer set search_path = public as $$
declare r public.authorization_requests; v_status public.auth_status; v_count public.inventory_counts; it record; v_exp numeric;
begin
  select * into r from public.authorization_requests where id = p_id for update;
  if r.id is null then raise exception 'Solicitação não encontrada'; end if;
  if not public.is_owner(r.company_id) then raise exception 'Somente o proprietário pode decidir'; end if;
  if r.status <> 'pendente' then raise exception 'Solicitação já decidida'; end if;
  v_status := case when p_approve then 'aprovada' else 'recusada' end;

  if p_approve and r.type in ('ajuste_estoque','baixa_mercadoria') then
    perform public._apply_stock(r.company_id, r.store_id, (r.payload->>'product_id')::uuid,
      coalesce((r.payload->>'movement_type')::public.movement_type, case when r.type='baixa_mercadoria' then 'perda' else 'ajuste' end),
      (r.payload->>'quantity')::numeric, r.reason, r.id, null, 'auth:'||r.id);
    v_status := 'utilizada';
  elsif r.type = 'divergencia_inventario' then
    select * into v_count from public.inventory_counts where id = (r.payload->>'count_id')::uuid for update;
    if p_approve then
      for it in select * from public.inventory_count_items where count_id = v_count.id loop
        select quantity into v_exp from public.stock_levels where product_id = it.product_id and store_id = v_count.store_id;
        v_exp := coalesce(v_exp, 0);
        update public.inventory_count_items set expected_qty = v_exp where id = it.id;
        if it.counted_qty - v_exp <> 0 then
          perform public._apply_stock(r.company_id, v_count.store_id, it.product_id, 'inventario', it.counted_qty - v_exp, 'Inventário: '||v_count.name, r.id, v_count.id, 'inv:'||it.id);
        end if;
      end loop;
      update public.inventory_counts set status = 'aprovada' where id = v_count.id;
      v_status := 'utilizada';
    else
      update public.inventory_counts set status = 'recusada' where id = v_count.id;
    end if;
  end if;

  update public.authorization_requests set status = v_status, decided_by = auth.uid(), decided_at = now(), decision_note = p_note,
    used_at = case when v_status = 'utilizada' then now() end where id = p_id;
  perform public.write_audit(r.company_id, case when p_approve then 'approve' else 'reject' end, 'authorization_requests', p_id::text, jsonb_build_object('type', r.type, 'note', p_note));
  return v_status;
end $$;

create or replace function public.cancel_my_request(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.authorization_requests set status = 'cancelada' where id = p_id and requested_by = auth.uid() and status = 'pendente';
  if not found then raise exception 'Não é possível cancelar'; end if;
end $$;

-- Inventory
create or replace function public.create_inventory(p_store uuid, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_company uuid; v_id uuid;
begin
  select company_id into v_company from public.stores where id = p_store;
  if not public.has_any_role(v_company, array['proprietario','gerente_geral','estoquista','conferente']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  insert into public.inventory_counts(company_id, store_id, name, created_by) values (v_company, p_store, trim(p_name), auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.upsert_count_item(p_count uuid, p_product uuid, p_qty numeric)
returns void language plpgsql security definer set search_path = public as $$
declare c public.inventory_counts;
begin
  select * into c from public.inventory_counts where id = p_count;
  if c.id is null or c.status <> 'aberta' then raise exception 'Inventário não está aberto'; end if;
  if not public.has_any_role(c.company_id, array['proprietario','gerente_geral','estoquista','conferente']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  if p_qty < 0 then raise exception 'Quantidade inválida'; end if;
  insert into public.inventory_count_items(count_id, company_id, product_id, counted_qty, counted_by)
  values (p_count, c.company_id, p_product, p_qty, auth.uid())
  on conflict (count_id, product_id) do update set counted_qty = excluded.counted_qty, counted_by = auth.uid(), counted_at = now();
end $$;

create or replace function public.submit_inventory(p_count uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare c public.inventory_counts; v_auth uuid; n int;
begin
  select * into c from public.inventory_counts where id = p_count for update;
  if c.id is null or c.status <> 'aberta' then raise exception 'Inventário não está aberto'; end if;
  if not public.has_any_role(c.company_id, array['proprietario','gerente_geral','estoquista','conferente']::public.app_role[]) then raise exception 'Sem permissão'; end if;
  select count(*) into n from public.inventory_count_items where count_id = p_count;
  if n = 0 then raise exception 'Nenhum item contado'; end if;
  insert into public.authorization_requests(company_id, store_id, type, payload, amount, reason, requested_by)
  values (c.company_id, c.store_id, 'divergencia_inventario', jsonb_build_object('count_id', c.id, 'name', c.name, 'items', n), n, 'Aprovação do inventário '||c.name, auth.uid())
  returning id into v_auth;
  update public.inventory_counts set status = 'enviada', submitted_at = now(), authorization_id = v_auth where id = p_count;
  return v_auth;
end $$;

create or replace function public.inventory_divergence(p_count uuid)
returns table(product_id uuid, description text, counted numeric, expected numeric, difference numeric)
language plpgsql stable security definer set search_path = public as $$
declare c public.inventory_counts;
begin
  select * into c from public.inventory_counts where id = p_count;
  if not public.is_owner(c.company_id) then raise exception 'Somente o proprietário'; end if;
  return query select i.product_id, p.description, i.counted_qty,
    coalesce(i.expected_qty, sl.quantity, 0), i.counted_qty - coalesce(i.expected_qty, sl.quantity, 0)
  from public.inventory_count_items i join public.products p on p.id = i.product_id
  left join public.stock_levels sl on sl.product_id = i.product_id and sl.store_id = c.store_id
  where i.count_id = p_count order by p.description;
end $$;

-- PDV
create or replace function public.open_cash_session(p_register uuid, p_opening numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare reg public.cash_registers; v_id uuid;
begin
  select * into reg from public.cash_registers where id = p_register and active;
  if reg.id is null then raise exception 'Caixa inválido'; end if;
  if not public.has_any_role(reg.company_id, array['proprietario','gerente_geral','operador_caixa']::public.app_role[]) then raise exception 'Sem permissão para operar caixa'; end if;
  if p_opening is null or p_opening < 0 then raise exception 'Fundo de troco inválido'; end if;
  if exists (select 1 from public.cash_sessions where operator_id = auth.uid() and status = 'aberto') then raise exception 'Você já possui um caixa aberto'; end if;
  insert into public.cash_sessions(company_id, store_id, register_id, operator_id, opening_amount)
  values (reg.company_id, reg.store_id, reg.id, auth.uid(), round(p_opening,2)) returning id into v_id;
  perform public.write_audit(reg.company_id, 'open', 'cash_sessions', v_id::text, jsonb_build_object('opening', p_opening));
  return v_id;
end $$;

create or replace function public.cash_movement(p_session uuid, p_type text, p_amount numeric, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare s public.cash_sessions; v_id uuid;
begin
  select * into s from public.cash_sessions where id = p_session;
  if s.id is null or s.status <> 'aberto' then raise exception 'Caixa não está aberto'; end if;
  if s.operator_id <> auth.uid() and not public.is_owner(s.company_id) then raise exception 'Sem permissão'; end if;
  insert into public.cash_movements(company_id, session_id, type, amount, reason, created_by)
  values (s.company_id, s.id, p_type, round(p_amount,2), p_reason, auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.session_expected_cash(p_session uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select s.opening_amount
    + coalesce((select sum(case when m.type='suprimento' then m.amount else -m.amount end) from public.cash_movements m where m.session_id = s.id),0)
    + coalesce((select sum(p.amount - p.change_amount) from public.sale_payments p join public.sales v on v.id = p.sale_id where v.session_id = s.id and v.status = 'finalizada' and p.method = 'dinheiro'),0)
  from public.cash_sessions s where s.id = p_session
$$;
revoke execute on function public.session_expected_cash(uuid) from public, anon, authenticated;

create or replace function public.close_cash_session(p_session uuid, p_declared numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.cash_sessions; v_exp numeric;
begin
  select * into s from public.cash_sessions where id = p_session for update;
  if s.id is null or s.status <> 'aberto' then raise exception 'Caixa não está aberto'; end if;
  if s.operator_id <> auth.uid() and not public.is_owner(s.company_id) then raise exception 'Sem permissão'; end if;
  if p_declared is null or p_declared < 0 then raise exception 'Valor declarado inválido'; end if;
  if exists (select 1 from public.sales where session_id = s.id and status = 'suspensa') then raise exception 'Existem vendas suspensas neste caixa'; end if;
  v_exp := public.session_expected_cash(s.id);
  update public.cash_sessions set status = 'fechado', closed_at = now(), declared_amount = round(p_declared,2), expected_amount = v_exp, difference = round(p_declared,2) - v_exp where id = s.id;
  perform public.write_audit(s.company_id, 'close', 'cash_sessions', s.id::text, jsonb_build_object('declared', p_declared, 'expected', v_exp));
  return jsonb_build_object('declared', round(p_declared,2), 'expected', v_exp, 'difference', round(p_declared,2) - v_exp);
end $$;

-- p_items: [{product_id, quantity}] ; p_payments: [{method, amount}]
create or replace function public.finalize_sale(p_session uuid, p_items jsonb, p_payments jsonb, p_discount_auth uuid, p_suspend boolean, p_idem text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.cash_sessions; v_sale uuid; it jsonb; pr public.products; v_sub numeric := 0; v_disc numeric := 0; v_total numeric;
  a public.authorization_requests; pay jsonb; v_paid numeric := 0; v_cash numeric := 0; v_change numeric := 0; v_q numeric;
begin
  if p_idem is not null then
    select id into v_sale from public.sales where idempotency_key = p_idem;
    if v_sale is not null then return jsonb_build_object('sale_id', v_sale, 'duplicate', true); end if;
  end if;
  select * into s from public.cash_sessions where id = p_session;
  if s.id is null or s.status <> 'aberto' then raise exception 'Caixa não está aberto'; end if;
  if s.operator_id <> auth.uid() then raise exception 'Caixa pertence a outro operador'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Venda sem itens'; end if;

  insert into public.sales(company_id, store_id, session_id, operator_id, status, idempotency_key)
  values (s.company_id, s.store_id, s.id, auth.uid(), case when p_suspend then 'suspensa' else 'finalizada' end, p_idem) returning id into v_sale;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into pr from public.products where id = (it->>'product_id')::uuid and company_id = s.company_id and active;
    if pr.id is null then raise exception 'Produto inválido na venda'; end if;
    v_q := (it->>'quantity')::numeric;
    if v_q is null or v_q <= 0 then raise exception 'Quantidade inválida'; end if;
    if not pr.sold_by_weight and v_q <> trunc(v_q) then raise exception 'Produto % é vendido por unidade', pr.description; end if;
    insert into public.sale_items(sale_id, company_id, product_id, description, quantity, unit_price, total)
    values (v_sale, s.company_id, pr.id, pr.description, v_q, pr.sale_price, round(pr.sale_price * v_q, 2));
    v_sub := v_sub + round(pr.sale_price * v_q, 2);
  end loop;

  if p_discount_auth is not null then
    select * into a from public.authorization_requests where id = p_discount_auth for update;
    if a.id is null or a.type <> 'desconto' or a.status <> 'aprovada' or a.requested_by <> auth.uid() or a.company_id <> s.company_id then
      raise exception 'Autorização de desconto inválida ou já utilizada'; end if;
    v_disc := round(a.amount, 2);
    if v_disc > v_sub then raise exception 'Desconto maior que o subtotal'; end if;
    if not p_suspend then
      update public.authorization_requests set status = 'utilizada', used_at = now(), payload = payload || jsonb_build_object('sale_id', v_sale) where id = a.id;
    end if;
  end if;
  v_total := v_sub - v_disc;

  if not p_suspend then
    for pay in select * from jsonb_array_elements(coalesce(p_payments,'[]'::jsonb)) loop
      if (pay->>'amount')::numeric <= 0 then raise exception 'Pagamento inválido'; end if;
      v_paid := v_paid + round((pay->>'amount')::numeric, 2);
      if pay->>'method' = 'dinheiro' then v_cash := v_cash + round((pay->>'amount')::numeric, 2); end if;
    end loop;
    if v_paid < v_total then raise exception 'Pagamento insuficiente (faltam R$ %)', v_total - v_paid; end if;
    v_change := v_paid - v_total;
    if v_change > v_cash then raise exception 'Troco só pode ser dado sobre pagamento em dinheiro'; end if;
    for pay in select * from jsonb_array_elements(p_payments) loop
      insert into public.sale_payments(sale_id, company_id, method, amount, change_amount)
      values (v_sale, s.company_id, pay->>'method', round((pay->>'amount')::numeric,2), case when pay->>'method' = 'dinheiro' then least(v_change, round((pay->>'amount')::numeric,2)) else 0 end);
      if pay->>'method' = 'dinheiro' then v_change := v_change - least(v_change, round((pay->>'amount')::numeric,2)); end if;
    end loop;
    v_change := v_paid - v_total;
    for it in select jsonb_build_object('product_id', product_id, 'quantity', quantity, 'id', id) from public.sale_items where sale_id = v_sale loop
      perform public._apply_stock(s.company_id, s.store_id, (it->>'product_id')::uuid, 'venda', -(it->>'quantity')::numeric, 'Venda', null, v_sale, 'sale:'||(it->>'id'));
    end loop;
  end if;

  update public.sales set subtotal = v_sub, discount = v_disc, total = v_total, discount_authorization_id = p_discount_auth,
    finalized_at = case when p_suspend then null else now() end where id = v_sale;
  return jsonb_build_object('sale_id', v_sale, 'subtotal', v_sub, 'discount', v_disc, 'total', v_total, 'change', v_change);
end $$;

create or replace function public.resume_sale(p_sale uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.sales;
begin
  select * into v from public.sales where id = p_sale for update;
  if v.id is null or v.status <> 'suspensa' or v.operator_id <> auth.uid() then raise exception 'Venda não pode ser retomada'; end if;
  update public.sales set status = 'retomada' where id = p_sale;
  return jsonb_build_object('items', (select jsonb_agg(jsonb_build_object('product_id', product_id, 'quantity', quantity)) from public.sale_items where sale_id = p_sale),
    'discount_authorization_id', v.discount_authorization_id);
end $$;

create or replace function public.cancel_sale(p_sale uuid, p_auth uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v public.sales; a public.authorization_requests; it record;
begin
  select * into v from public.sales where id = p_sale for update;
  if v.id is null or v.status <> 'finalizada' then raise exception 'Venda não pode ser cancelada'; end if;
  if not public.is_owner(v.company_id) then
    select * into a from public.authorization_requests where id = p_auth for update;
    if a.id is null or a.type <> 'cancelamento_venda' or a.status <> 'aprovada' or a.requested_by <> auth.uid() or (a.payload->>'sale_id')::uuid <> p_sale then
      raise exception 'Cancelamento exige autorização aprovada do proprietário'; end if;
    update public.authorization_requests set status = 'utilizada', used_at = now() where id = a.id;
  end if;
  if exists (select 1 from public.cash_sessions where id = v.session_id and status = 'fechado') and not public.is_owner(v.company_id) then
    raise exception 'Caixa já fechado'; end if;
  for it in select * from public.sale_items where sale_id = p_sale loop
    perform public._apply_stock(v.company_id, v.store_id, it.product_id, 'cancelamento_venda', it.quantity, 'Cancelamento de venda', p_auth, p_sale, 'cancel:'||it.id);
  end loop;
  update public.sales set status = 'cancelada', cancelled_at = now() where id = p_sale;
  perform public.write_audit(v.company_id, 'cancel', 'sales', p_sale::text, jsonb_build_object('authorization', p_auth));
end $$;

-- Dashboard (finance-gated)
create or replace function public.dashboard_summary(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb; fin boolean;
begin
  if not public.is_member(p_company) then raise exception 'Sem acesso'; end if;
  fin := public.can_see_finance(p_company);
  v := jsonb_build_object(
    'products', (select count(*) from public.products where company_id = p_company and active),
    'low_stock', (select count(*) from public.stock_levels sl join public.products p on p.id = sl.product_id where sl.company_id = p_company and p.active and sl.quantity <= p.min_stock and p.min_stock > 0),
    'pending_auth', (select count(*) from public.authorization_requests where company_id = p_company and status = 'pendente'),
    'open_sessions', (select count(*) from public.cash_sessions where company_id = p_company and status = 'aberto'),
    'finance', fin);
  if fin then
    v := v || jsonb_build_object(
      'sales_today', (select coalesce(sum(total),0) from public.sales where company_id = p_company and status = 'finalizada' and finalized_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
      'tickets_today', (select count(*) from public.sales where company_id = p_company and status = 'finalizada' and finalized_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
      'sales_7d', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'total', coalesce((select sum(total) from public.sales where company_id = p_company and status='finalizada' and (finalized_at at time zone 'America/Sao_Paulo')::date = d::date),0)) order by d), '[]'::jsonb)
        from generate_series((now() at time zone 'America/Sao_Paulo')::date - 6, (now() at time zone 'America/Sao_Paulo')::date, interval '1 day') d),
      'stock_value', case when public.is_owner(p_company) then (select coalesce(sum(sl.quantity * coalesce(pc.cost,0)),0) from public.stock_levels sl left join public.product_costs pc on pc.product_id = sl.product_id where sl.company_id = p_company and sl.quantity > 0) end);
  end if;
  return v;
end $$;

revoke execute on all functions in schema public from anon;

alter publication supabase_realtime add table public.authorization_requests;
