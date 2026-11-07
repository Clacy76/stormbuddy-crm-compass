create table public.jackie_lines (
  company_id uuid primary key references public.companies(id) on delete cascade,
  phone_number text not null unique check (phone_number ~ '^\+1[0-9]{10}$'),
  enabled boolean not null default false,
  business_name text not null default '' check (char_length(business_name) <= 120),
  transfer_number text check (transfer_number is null or transfer_number ~ '^\+1[0-9]{10}$'),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.jackie_lines to authenticated;
grant all on public.jackie_lines to service_role;
alter table public.jackie_lines enable row level security;
create policy jackie_lines_read on public.jackie_lines for select to authenticated
  using (public.has_company_role(company_id, array['owner','office']));
create policy jackie_lines_owner_write on public.jackie_lines for all to authenticated
  using (public.has_company_role(company_id, array['owner']))
  with check (public.has_company_role(company_id, array['owner']));

create table public.jackie_calls (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  call_sid text not null unique check (call_sid ~ '^CA[0-9a-f]{32}$'),
  from_number text,
  status text not null default 'in_progress',
  turns int not null default 0,
  transcript jsonb not null default '[]'::jsonb,
  collected jsonb not null default '{}'::jsonb,
  summary text,
  appointment_request text,
  transfer_requested boolean not null default false,
  transfer_result text,
  disclosure_given boolean not null default false,
  lead_rec_id text,
  lead_was_duplicate boolean not null default false,
  duration_seconds int,
  usage_recorded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jackie_calls_company_idx on public.jackie_calls (company_id, created_at desc);
grant select on public.jackie_calls to authenticated;
grant all on public.jackie_calls to service_role;
alter table public.jackie_calls enable row level security;
create policy jackie_calls_read on public.jackie_calls for select to authenticated
  using (public.has_company_role(company_id, array['owner','office']));