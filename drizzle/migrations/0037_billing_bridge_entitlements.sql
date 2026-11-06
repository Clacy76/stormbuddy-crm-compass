create table public.billing_entitlements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  environment text not null default 'sandbox',
  external_source text not null default 'stormbuddy_2',
  external_company_id text not null,
  external_user_id text,
  external_customer_id text,
  external_subscription_id text not null,
  product_key text not null,
  product_area text not null default 'crm',
  status text not null default 'active',
  seat_limit integer not null default 1,
  agents text[] not null default '{}',
  jackie boolean not null default false,
  billing_cycle text not null default 'monthly',
  current_period_end timestamptz,
  owner_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (external_subscription_id, environment)
);
create index idx_billing_entitlements_company on public.billing_entitlements(company_id);
create index idx_billing_entitlements_external_company on public.billing_entitlements(external_company_id, environment);
grant select on public.billing_entitlements to authenticated;
grant all on public.billing_entitlements to service_role;
alter table public.billing_entitlements enable row level security;
create policy "members read own billing" on public.billing_entitlements for select to authenticated using (company_id is not null and public.is_member(company_id));

create table public.billing_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  environment text not null,
  kind text not null,
  payload jsonb not null,
  processed_at timestamptz not null default now()
);
grant all on public.billing_events to service_role;
alter table public.billing_events enable row level security;