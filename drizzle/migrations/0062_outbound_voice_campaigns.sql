-- AI outbound voice (First on the Door). Disabled by default; dialing requires every gate.
create table public.outbound_voice_consents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  property_id uuid references public.monitored_properties(id) on delete cascade,
  phone text not null check (phone ~ '^\+1[0-9]{10}$'),
  channel text not null default 'ai_voice_call' check (channel = 'ai_voice_call'),
  consent_text text not null check (char_length(consent_text) between 20 and 4000),
  signer_name text not null check (char_length(signer_name) between 2 and 120),
  method text not null check (method in ('e_signature','written_form','recorded_verbal_with_written_confirmation')),
  evidence_ref text not null check (char_length(evidence_ref) between 3 and 500),
  captured_at timestamptz not null,
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  revoked_at timestamptz,
  recorded_by uuid not null,
  created_at timestamptz not null default now()
);
create index on public.outbound_voice_consents(company_id, phone);
grant select, insert, update on public.outbound_voice_consents to authenticated;
grant all on public.outbound_voice_consents to service_role;
alter table public.outbound_voice_consents enable row level security;
create policy ovc_read on public.outbound_voice_consents for select to authenticated using (public.is_super_admin() or public.has_company_role(company_id, array['owner','office']));
create policy ovc_insert on public.outbound_voice_consents for insert to authenticated with check (public.has_company_role(company_id, array['owner','office']) and recorded_by = auth.uid() and not public.is_sandbox_company(company_id));
create policy ovc_revoke on public.outbound_voice_consents for update to authenticated using (public.has_company_role(company_id, array['owner','office'])) with check (revoked_at is not null);

create table public.outbound_dnc (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade, -- null = platform-wide
  phone text not null check (phone ~ '^\+1[0-9]{10}$'),
  source text not null check (source in ('opt_out_request','internal_dnc','national_dnc','state_dnc','admin')),
  note text check (note is null or char_length(note) <= 500),
  added_by uuid,
  added_at timestamptz not null default now()
);
create unique index outbound_dnc_uniq on public.outbound_dnc(coalesce(company_id,'00000000-0000-0000-0000-000000000000'::uuid), phone);
grant select, insert on public.outbound_dnc to authenticated;
grant all on public.outbound_dnc to service_role;
alter table public.outbound_dnc enable row level security;
create policy dnc_read on public.outbound_dnc for select to authenticated using (public.is_super_admin() or (company_id is not null and public.has_company_role(company_id, array['owner','office'])));
create policy dnc_insert on public.outbound_dnc for insert to authenticated with check (company_id is not null and public.is_member(company_id) and added_by = auth.uid());

create table public.outbound_campaigns (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  agent_id uuid references public.phone_agents(id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  storm_event_key text,
  storm_since timestamptz,
  min_hail_inches numeric not null default 1 check (min_hail_inches between 0 and 10),
  caller_id text check (caller_id is null or caller_id ~ '^\+1[0-9]{10}$'),
  script text not null default '' check (char_length(script) <= 2000),
  call_start_hour int not null default 9 check (call_start_hour between 8 and 20),
  call_end_hour int not null default 19 check (call_end_hour between 9 and 21 and call_end_hour > call_start_hour),
  max_calls int not null default 25 check (max_calls between 1 and 500),
  max_spend_cents int not null default 2500 check (max_spend_cents between 0 and 100000),
  max_attempts_per_30d int not null default 1 check (max_attempts_per_30d between 1 and 3),
  dry_run boolean not null default true,
  status text not null default 'draft' check (status in ('draft','submitted','approved','running','paused','stopped','completed')),
  submitted_by uuid, submitted_at timestamptz,
  approved_by uuid, approved_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.outbound_campaigns to authenticated;
grant all on public.outbound_campaigns to service_role;
alter table public.outbound_campaigns enable row level security;
create policy oc_read on public.outbound_campaigns for select to authenticated using (public.is_super_admin() or public.has_company_role(company_id, array['owner','office']));
create policy oc_insert on public.outbound_campaigns for insert to authenticated with check (public.has_company_role(company_id, array['owner']) and created_by = auth.uid() and status = 'draft' and dry_run and not public.is_sandbox_company(company_id));
-- owners may edit only drafts and may only move to draft/submitted/paused/stopped; approval is super-admin via server function
create policy oc_update on public.outbound_campaigns for update to authenticated using (public.has_company_role(company_id, array['owner']) and status in ('draft','submitted','approved','running','paused')) with check (status in ('draft','submitted','paused','stopped') and approved_by is not distinct from approved_by);

create or replace function public.outbound_campaign_guard() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' then
    if new.approved_by is distinct from old.approved_by or new.approved_at is distinct from old.approved_at then raise exception 'Approval is set by StormBuddy admins only'; end if;
    if old.status <> 'draft' and new.status = 'draft' then null; end if;
    if new.status in ('submitted','paused','stopped') and old.status = new.status then null; end if;
    if old.status <> 'draft' and (new.name, new.script, new.caller_id, new.max_calls, new.max_spend_cents, new.call_start_hour, new.call_end_hour, new.dry_run) is distinct from (old.name, old.script, old.caller_id, old.max_calls, old.max_spend_cents, old.call_start_hour, old.call_end_hour, old.dry_run) then
      raise exception 'Only draft campaigns can be edited'; end if;
    if new.dry_run = false then raise exception 'Live mode is set by StormBuddy admins only'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger outbound_campaign_guard before update on public.outbound_campaigns for each row execute function public.outbound_campaign_guard();

create table public.outbound_calls (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.outbound_campaigns(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  property_id uuid,
  phone text not null,
  consent_id uuid references public.outbound_voice_consents(id),
  eligible boolean not null,
  reasons text[] not null default '{}',
  mode text not null check (mode in ('preview','dry_run','live','owner_test')),
  outcome text not null default 'pending' check (outcome in ('pending','ineligible','dry_run_would_call','blocked','queued','completed','no_answer','voicemail','opted_out','failed','appointment_requested')),
  call_sid text,
  connected_seconds int not null default 0,
  cost_cents int not null default 0,
  lead_rec_id text,
  created_at timestamptz not null default now(),
  unique (campaign_id, phone, mode)
);
create index on public.outbound_calls(company_id, phone, created_at desc);
grant select on public.outbound_calls to authenticated;
grant all on public.outbound_calls to service_role;
alter table public.outbound_calls enable row level security;
create policy ocl_read on public.outbound_calls for select to authenticated using (public.is_super_admin() or public.has_company_role(company_id, array['owner','office']));

create table public.outbound_audit (
  id uuid primary key default gen_random_uuid(),
  company_id uuid, campaign_id uuid, actor uuid, action text not null, detail jsonb not null default '{}'::jsonb, at timestamptz not null default now()
);
grant select on public.outbound_audit to authenticated;
grant all on public.outbound_audit to service_role;
alter table public.outbound_audit enable row level security;
create policy oa_read on public.outbound_audit for select to authenticated using (public.is_super_admin() or (company_id is not null and public.has_company_role(company_id, array['owner','office'])));