create extension if not exists pgcrypto;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_person text,
  phone text,
  email text,
  gstin text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  quote_no text not null unique,
  subject text not null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'approved')),
  date date not null default current_date,
  valid_until date,
  line_items jsonb not null default '[]'::jsonb,
  subtotal numeric(12, 2) not null default 0,
  tax_amount numeric(12, 2) not null default 0,
  grand_total numeric(12, 2) not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  quotation_id uuid references public.quotations(id) on delete set null,
  order_no text not null unique,
  subject text not null,
  status text not null default 'approved' check (status in ('approved', 'in_production', 'delivered')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'partial', 'paid')),
  total_amount numeric(12, 2) not null default 0,
  paid_amount numeric(12, 2) not null default 0,
  balance_amount numeric(12, 2) not null default 0,
  expected_delivery date,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  mode text not null default 'bank',
  reference text,
  notes text,
  payment_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists customers_name_idx on public.customers using btree (name);
create index if not exists quotations_customer_id_idx on public.quotations (customer_id);
create index if not exists orders_customer_id_idx on public.orders (customer_id);
create index if not exists orders_quotation_id_idx on public.orders (quotation_id);
create index if not exists payments_order_id_idx on public.payments (order_id);

alter table public.customers enable row level security;
alter table public.quotations enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;

drop policy if exists "Allow authenticated read customers" on public.customers;
drop policy if exists "Allow authenticated write customers" on public.customers;
drop policy if exists "Allow authenticated read quotations" on public.quotations;
drop policy if exists "Allow authenticated write quotations" on public.quotations;
drop policy if exists "Allow authenticated read orders" on public.orders;
drop policy if exists "Allow authenticated write orders" on public.orders;
drop policy if exists "Allow authenticated read payments" on public.payments;
drop policy if exists "Allow authenticated write payments" on public.payments;

create policy "Allow authenticated read customers" on public.customers for select to authenticated using (true);
create policy "Allow authenticated write customers" on public.customers for all to authenticated using (true) with check (true);
create policy "Allow authenticated read quotations" on public.quotations for select to authenticated using (true);
create policy "Allow authenticated write quotations" on public.quotations for all to authenticated using (true) with check (true);
create policy "Allow authenticated read orders" on public.orders for select to authenticated using (true);
create policy "Allow authenticated write orders" on public.orders for all to authenticated using (true) with check (true);
create policy "Allow authenticated read payments" on public.payments for select to authenticated using (true);
create policy "Allow authenticated write payments" on public.payments for all to authenticated using (true) with check (true);
