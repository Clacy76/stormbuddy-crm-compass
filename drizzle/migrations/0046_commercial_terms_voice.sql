-- Versioned commercial terms: authorized email rates + First on the Door voice allowance foundation.

-- 1) Version + terms snapshot on the platform marketing settings, and set the authorized rates.
alter table public.marketing_settings
  add column if not exists terms_version text not null default '2026-11-06.v1',
  add column if not exists terms jsonb not null default '{}'::jsonb;

update public.marketing_settings set
  rate_cents_per_recipient = 1,
  minimum_cents = 500,
  terms_version = '2026-11-06.v1',
  terms = jsonb_build_object(
    'email', jsonb_build_object(
      'rate_cents_per_recipient', 1,
      'minimum_cents', 500,
      'recurring_fee', false,
      'note', 'Each campaign is separately quoted and paid; dedupe/suppression before price.'
    ),
    'voice', jsonb_build_object(
      'included_minutes_per_cycle', 300,
      'overage_cents_per_minute', 30,
      'domestic_only', true,
      'rollover', false,
      'per_seat', false,
      'pause_at_exhaustion_default', true,
      'alert_thresholds_pct', jsonb_build_array(80, 100),
      'tier_status', 'proposed_unapproved'
    )
  ),
  updated_at = now();

-- 2) Rate snapshot + reconciliation on campaigns (rate locked at quote time; no retroactive changes).
alter table public.marketing_campaigns
  add column if not exists rate_snapshot jsonb,
  add column if not exists actual_sent int not null default 0,
  add column if not exists reconciled_at timestamptz;

-- 3) Voice usage ledger: one row per connected call, idempotent by provider call id.
create table if not exists public.voice_usage (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  cycle_start date not null,
  call_id text not null,
  connected boolean not null default false,
  is_retry boolean not null default false,
  connected_seconds int not null default 0 check (connected_seconds >= 0),
  destination_country text not null default 'US',
  source text not null default 'first_on_door',
  created_at timestamptz not null default now(),
  unique (company_id, call_id)
);
create index if not exists voice_usage_cycle_idx on public.voice_usage (company_id, cycle_start);

grant select on public.voice_usage to authenticated;
grant all on public.voice_usage to service_role;

alter table public.voice_usage enable row level security;
create policy voice_usage_member_read on public.voice_usage
  for select using (public.is_member(company_id));

-- 4) Per-company voice overage preference: pause at exhaustion by default;
--    metered overage requires explicit owner opt-in with a spending cap and rate approval.
create table if not exists public.voice_company_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  overage_enabled boolean not null default false,
  overage_cap_cents int check (overage_cap_cents is null or overage_cap_cents > 0),
  rate_approved_at timestamptz,
  terms_version text,
  updated_at timestamptz not null default now()
);

grant select, insert, update on public.voice_company_settings to authenticated;
grant all on public.voice_company_settings to service_role;

alter table public.voice_company_settings enable row level security;
create policy voice_settings_member_read on public.voice_company_settings
  for select using (public.is_member(company_id));
create policy voice_settings_owner_write on public.voice_company_settings
  for all using (public.has_company_role(company_id, array['owner']))
  with check (public.has_company_role(company_id, array['owner']));