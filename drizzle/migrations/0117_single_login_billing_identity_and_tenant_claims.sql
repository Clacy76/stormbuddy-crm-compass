-- Resolve billing owners across the entire auth directory, not just one API page.
-- Only the privileged billing receiver may call this function.
create or replace function public.find_billing_user_id(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from auth.users u
  where lower(u.email) = lower(btrim(p_email))
  order by u.created_at, u.id
  limit 1
$$;

revoke all on function public.find_billing_user_id(text) from public, anon, authenticated;
grant execute on function public.find_billing_user_id(text) to service_role;

-- Serialize claims for one source company and reuse its existing CRM tenant inside the
-- same transaction. The event's environment, not client input, controls sandbox isolation.
drop function public.claim_billing_company(text, text, uuid, uuid);

create function public.claim_billing_company(
  p_event_id text,
  p_name text,
  p_owner_id uuid,
  p_external_company_id text,
  p_existing_company_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_id uuid;
  v_environment text;
begin
  select company_id, environment
    into v_company_id, v_environment
    from public.billing_events
    where event_id = p_event_id
      and processing_status = 'processing'
    for update;
  if not found then
    raise exception 'billing event is not actively claimed';
  end if;

  if v_company_id is not null then
    return v_company_id;
  end if;

  -- Different event IDs for the same source company take the same transaction lock.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(v_environment),
    pg_catalog.hashtext(p_external_company_id)
  );

  v_company_id := p_existing_company_id;
  if v_company_id is null then
    select e.company_id
      into v_company_id
      from public.billing_entitlements e
      where e.external_company_id = p_external_company_id
        and e.environment = v_environment
        and e.product_area = 'crm'
        and e.company_id is not null
      order by e.updated_at desc, e.id desc
      limit 1;
  end if;

  if v_company_id is not null then
    if not exists (
      select 1 from public.companies c
      where c.id = v_company_id
        and c.is_sandbox = (v_environment = 'sandbox')
    ) then
      raise exception 'linked company does not exist or belongs to another environment';
    end if;
  else
    insert into public.companies (name, created_by, is_sandbox)
      values (p_name, p_owner_id, v_environment = 'sandbox')
      returning id into v_company_id;
  end if;

  update public.billing_events
    set company_id = v_company_id
    where event_id = p_event_id;
  return v_company_id;
end;
$$;

revoke all on function public.claim_billing_company(text, text, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.claim_billing_company(text, text, uuid, text, uuid) to service_role;
