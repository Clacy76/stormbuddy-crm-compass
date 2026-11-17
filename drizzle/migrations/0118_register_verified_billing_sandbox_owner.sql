alter table public.sandbox_users
  drop constraint sandbox_users_partner_check,
  drop constraint sandbox_users_enrollment_method_check;

alter table public.sandbox_users
  add constraint sandbox_users_partner_check
    check (partner in ('QXO', 'SRS', 'ABC', 'StormBuddy')),
  add constraint sandbox_users_enrollment_method_check
    check (enrollment_method in ('invite', 'partner_code', 'self_service', 'website_handoff', 'billing_bridge'));

create or replace function public.register_billing_sandbox_owner(
  p_event_id text,
  p_user_id uuid,
  p_rep_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_id uuid;
  v_event_email text;
  v_user_email text;
  v_confirmed timestamptz;
  v_existing_company_id uuid;
begin
  select e.company_id, e.payload->'customer'->>'email'
    into v_company_id, v_event_email
    from public.billing_events e
    where e.event_id = p_event_id
      and e.environment = 'sandbox'
      and e.processing_status = 'processing'
      and e.company_id is not null;

  if v_company_id is null then
    raise exception 'billing sandbox event is not actively claimed with a company';
  end if;

  if not exists (
    select 1 from public.companies c
    where c.id = v_company_id and c.is_sandbox
  ) then
    raise exception 'billing event company is not an isolated sandbox';
  end if;

  select u.email, u.email_confirmed_at
    into v_user_email, v_confirmed
    from auth.users u
    where u.id = p_user_id;

  if v_user_email is null or v_confirmed is null
     or lower(v_user_email) <> lower(btrim(v_event_email)) then
    raise exception 'billing owner must use the confirmed event email';
  end if;

  select s.company_id into v_existing_company_id
    from public.sandbox_users s
    where s.user_id = p_user_id;

  if v_existing_company_id is not null and v_existing_company_id <> v_company_id then
    raise exception 'This login already belongs to a different sandbox workspace';
  end if;

  insert into public.sandbox_users (
    user_id, company_id, rep_name, partner, via_partner_code,
    enrollment_method, enrollment_domain
  ) values (
    p_user_id, v_company_id, left(p_rep_name, 200), 'StormBuddy', false,
    'billing_bridge', lower(split_part(v_event_email, '@', 2))
  )
  on conflict (user_id) do nothing;
end;
$$;

revoke all on function public.register_billing_sandbox_owner(text, uuid, text) from public, anon, authenticated;
grant execute on function public.register_billing_sandbox_owner(text, uuid, text) to service_role;
