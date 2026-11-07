create table public.partner_access_codes (
  partner text primary key check (partner in ('QXO','SRS','ABC')),
  code_hash text,
  code_hint text,
  status text not null default 'disabled' check (status in ('active','disabled','revoked')),
  expires_at timestamptz, -- null = never expires
  max_workspaces int check (max_workspaces is null or max_workspaces between 1 and 1000),
  redemptions int not null default 0,
  last_used_at timestamptz,
  rotated_at timestamptz,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.partner_access_codes(partner) values ('QXO'),('SRS'),('ABC');
grant select on public.partner_access_codes to authenticated;
grant all on public.partner_access_codes to service_role;
alter table public.partner_access_codes enable row level security;
-- code_hash is never selectable by the app: view exposes safe columns to super admins only
create policy pac_admin on public.partner_access_codes for select to authenticated using (public.is_super_admin());
revoke select on public.partner_access_codes from authenticated;
grant select (partner, code_hint, status, expires_at, max_workspaces, redemptions, last_used_at, rotated_at, updated_at) on public.partner_access_codes to authenticated;

create table public.partner_access_audit (
  id uuid primary key default gen_random_uuid(),
  partner text, actor uuid, action text not null, detail jsonb not null default '{}'::jsonb, at timestamptz not null default now()
);
create index on public.partner_access_audit(actor, action, at desc);
grant select on public.partner_access_audit to authenticated;
grant all on public.partner_access_audit to service_role;
alter table public.partner_access_audit enable row level security;
create policy paa_admin on public.partner_access_audit for select to authenticated using (public.is_super_admin());

alter table public.sandbox_users add column if not exists via_partner_code boolean not null default false;

-- Super admin only: generate/rotate a code. Raw code is returned ONCE; only its SHA-256 is stored.
create or replace function public.rotate_partner_code(_partner text) returns text language plpgsql security definer set search_path = public, extensions as $$
declare raw text; h text;
begin
  if not public.is_super_admin() then raise exception 'Super admin access required'; end if;
  if _partner not in ('QXO','SRS','ABC') then raise exception 'Unknown partner'; end if;
  h := upper(encode(extensions.gen_random_bytes(12), 'hex'));
  raw := _partner || '-' || substr(h,1,6) || '-' || substr(h,7,6) || '-' || substr(h,13,6) || '-' || substr(h,19,6);
  update public.partner_access_codes set code_hash = encode(extensions.digest(raw, 'sha256'), 'hex'), code_hint = right(raw, 4), status = 'active', rotated_at = now(), updated_by = auth.uid(), updated_at = now() where partner = _partner;
  insert into public.partner_access_audit(partner, actor, action) values (_partner, auth.uid(), 'rotate');
  return raw;
end $$;

create or replace function public.set_partner_code_status(_partner text, _status text, _max int) returns void language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  if not public.is_super_admin() then raise exception 'Super admin access required'; end if;
  if _status not in ('active','disabled','revoked') then raise exception 'Bad status'; end if;
  update public.partner_access_codes set status = _status, max_workspaces = _max, code_hash = case when _status = 'revoked' then null else code_hash end, code_hint = case when _status = 'revoked' then null else code_hint end, updated_by = auth.uid(), updated_at = now() where partner = _partner;
  if _status = 'active' and (select code_hash from public.partner_access_codes where partner = _partner) is null then raise exception 'Generate a code first'; end if;
  if _status = 'revoked' then
    -- revoking also suspends every workspace created with this partner code
    for c in select company_id from public.sandbox_users where partner = _partner and via_partner_code loop
      perform public.set_platform_control(c, 'account', false, 'Partner code revoked');
    end loop;
  end if;
  insert into public.partner_access_audit(partner, actor, action, detail) values (_partner, auth.uid(), 'status:' || _status, jsonb_build_object('max_workspaces', _max));
end $$;

-- Redeem: creates a private sandbox workspace for this login. Rate limited; never grants admin roles.
create or replace function public.redeem_partner_code(_code text) returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare n text := upper(regexp_replace(trim(coalesce(_code,'')), '\s', '', 'g')); pc public.partner_access_codes; cid uuid; fails int; used int; em text;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  select count(*) into fails from public.partner_access_audit where actor = auth.uid() and action = 'redeem_failed' and at > now() - interval '15 minutes';
  if fails >= 5 then raise exception 'Too many attempts. Wait 15 minutes and try again.'; end if;
  select * into pc from public.partner_access_codes where code_hash = encode(extensions.digest(n, 'sha256'), 'hex') and status = 'active' and (expires_at is null or expires_at > now()) for update;
  if pc.partner is null then
    insert into public.partner_access_audit(actor, action) values (auth.uid(), 'redeem_failed');
    return null;
  end if;
  if exists (select 1 from public.sandbox_users where user_id = auth.uid()) then
    return (select company_id from public.sandbox_users where user_id = auth.uid());
  end if;
  if exists (select 1 from public.company_members where user_id = auth.uid()) or public.is_super_admin() or exists (select 1 from public.platform_roles where user_id = auth.uid()) then
    raise exception 'Use a separate new login for the demo. This account already belongs to a real company.';
  end if;
  select count(*) into used from public.sandbox_users where partner = pc.partner and via_partner_code;
  if pc.max_workspaces is not null and used >= pc.max_workspaces then raise exception 'This partner code has reached its workspace limit. Contact StormBuddy.'; end if;
  select email into em from auth.users where id = auth.uid();
  insert into public.companies (name, created_by, is_sandbox) values (pc.partner || ' Training — ' || split_part(coalesce(em,'rep'), '@', 1), auth.uid(), true) returning id into cid;
  insert into public.sandbox_users (user_id, company_id, rep_name, partner, via_partner_code) values (auth.uid(), cid, split_part(coalesce(em,'rep'), '@', 1), pc.partner, true);
  insert into public.company_members (company_id, user_id, role) values (cid, auth.uid(), 'owner');
  update public.partner_access_codes set redemptions = redemptions + 1, last_used_at = now() where partner = pc.partner;
  insert into public.partner_access_audit(partner, actor, action, detail) values (pc.partner, auth.uid(), 'redeem', jsonb_build_object('company', cid));
  return cid;
end $$;

-- Existing single-use invites keep working; unknown codes fall through to permanent partner codes.
CREATE OR REPLACE FUNCTION public.accept_sandbox_invite(_code text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.sandbox_invites; cid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO inv FROM public.sandbox_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL THEN
    cid := public.redeem_partner_code(_code);
    IF cid IS NULL THEN RAISE EXCEPTION 'That demo code is invalid, used or expired'; END IF;
    RETURN cid;
  END IF;
  IF inv.used_by IS NOT NULL OR inv.expires_at < now() THEN RAISE EXCEPTION 'That demo code is invalid, used or expired'; END IF;
  IF EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid()) OR public.is_super_admin() THEN
    RAISE EXCEPTION 'Use a separate new login for the demo. This account already belongs to a real company.';
  END IF;
  INSERT INTO public.companies (name, created_by, is_sandbox) VALUES (inv.partner || ' Demo — ' || inv.rep_name, auth.uid(), true) RETURNING id INTO cid;
  INSERT INTO public.sandbox_users (user_id, company_id, rep_name, partner) VALUES (auth.uid(), cid, inv.rep_name, inv.partner);
  INSERT INTO public.company_members (company_id, user_id, role) VALUES (cid, auth.uid(), 'owner');
  UPDATE public.sandbox_invites SET used_by = auth.uid(), used_at = now(), company_id = cid WHERE code = inv.code;
  RETURN cid;
END $$;
revoke all on function public.rotate_partner_code(text), public.set_partner_code_status(text,text,int), public.redeem_partner_code(text) from public, anon;
grant execute on function public.rotate_partner_code(text), public.set_partner_code_status(text,text,int), public.redeem_partner_code(text) to authenticated;