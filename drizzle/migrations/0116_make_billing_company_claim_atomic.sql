create or replace function public.claim_billing_company(
  p_event_id text,
  p_name text,
  p_owner_id uuid,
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

  if p_existing_company_id is not null then
    select id into v_company_id from public.companies where id = p_existing_company_id;
    if v_company_id is null then
      raise exception 'linked company does not exist';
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

revoke all on function public.claim_billing_company(text, text, uuid, uuid) from public;
revoke all on function public.claim_billing_company(text, text, uuid, uuid) from anon;
revoke all on function public.claim_billing_company(text, text, uuid, uuid) from authenticated;
grant execute on function public.claim_billing_company(text, text, uuid, uuid) to service_role;