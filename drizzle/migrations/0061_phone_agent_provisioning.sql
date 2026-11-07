create table public.phone_agents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null default 'Jackie' check (char_length(name) between 1 and 40),
  voice text not null default 'Google.en-US-Chirp3-HD-Aoede' check (char_length(voice) <= 80),
  greeting text check (greeting is null or char_length(greeting) <= 400),
  business_name text not null default '' check (char_length(business_name) <= 120),
  hours jsonb not null default '{}'::jsonb,
  timezone text not null default 'America/Chicago' check (char_length(timezone) <= 60),
  forwarding_number text check (forwarding_number is null or forwarding_number ~ '^\+1[0-9]{10}$'),
  status text not null default 'draft' check (status in ('draft','active','paused')),
  monthly_minute_cap int not null default 300 check (monthly_minute_cap between 0 and 100000),
  allow_overage boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index phone_agents_company_idx on public.phone_agents(company_id);
grant select on public.phone_agents to authenticated;
grant all on public.phone_agents to service_role;
alter table public.phone_agents enable row level security;
create policy phone_agents_read on public.phone_agents for select to authenticated
  using (public.is_super_admin() or public.has_company_role(company_id, array['owner','office']));

create table public.phone_numbers (
  id uuid primary key default gen_random_uuid(),
  phone_number text not null unique check (phone_number ~ '^\+1[0-9]{10}$'),
  twilio_sid text unique check (twilio_sid is null or twilio_sid ~ '^PN[0-9a-f]{32}$'),
  number_type text not null default 'local' check (number_type in ('local','toll_free')),
  company_id uuid references public.companies(id) on delete set null,
  agent_id uuid references public.phone_agents(id) on delete set null,
  is_primary boolean not null default false,
  status text not null default 'assigned' check (status in ('assigned','unassigned','released')),
  capabilities jsonb not null default '{}'::jsonb,
  monthly_cost_cents int,
  purchased_by uuid,
  purchased_at timestamptz not null default now(),
  released_at timestamptz,
  updated_at timestamptz not null default now(),
  check (agent_id is null or company_id is not null)
);
create unique index phone_numbers_one_primary on public.phone_numbers(agent_id) where is_primary and status = 'assigned';
grant select on public.phone_numbers to authenticated;
grant all on public.phone_numbers to service_role;
alter table public.phone_numbers enable row level security;
create policy phone_numbers_read on public.phone_numbers for select to authenticated
  using (public.is_super_admin() or (company_id is not null and public.has_company_role(company_id, array['owner','office'])));

create or replace function public.phone_number_tenant_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.agent_id is not null and not exists (select 1 from public.phone_agents a where a.id = new.agent_id and a.company_id = new.company_id) then
    raise exception 'Number and agent must belong to the same company';
  end if;
  return new;
end $$;
create trigger phone_numbers_tenant_guard before insert or update on public.phone_numbers for each row execute function public.phone_number_tenant_guard();

create table public.phone_admin_audit (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null,
  action text not null,
  company_id uuid,
  agent_id uuid,
  phone_number text,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index phone_admin_audit_at on public.phone_admin_audit(at desc);
grant select on public.phone_admin_audit to authenticated;
grant all on public.phone_admin_audit to service_role;
alter table public.phone_admin_audit enable row level security;
create policy phone_admin_audit_read on public.phone_admin_audit for select to authenticated using (public.is_super_admin());

alter table public.jackie_calls add column if not exists agent_id uuid references public.phone_agents(id) on delete set null;