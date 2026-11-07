alter table public.phone_agents add column kind text not null default 'inbound' check (kind in ('inbound','outbound'));
alter table public.phone_agents alter column name drop default;
-- Outbound agent identity is fixed as "Jackie"; inbound receptionists keep their own name.
alter table public.phone_agents add constraint phone_agents_outbound_named_jackie check (kind <> 'outbound' or name = 'Jackie');
create unique index phone_agents_one_outbound_per_company on public.phone_agents(company_id) where kind = 'outbound';
create or replace function public.phone_agent_kind_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.kind <> old.kind then raise exception 'An agent cannot switch between inbound and outbound'; end if;
  return new;
end $$;
create trigger phone_agent_kind_guard before update on public.phone_agents for each row execute function public.phone_agent_kind_guard();

alter table public.phone_numbers add column purpose text check (purpose in ('inbound','outbound'));
create or replace function public.phone_number_tenant_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if new.agent_id is not null then
    select kind into k from public.phone_agents a where a.id = new.agent_id and a.company_id = new.company_id;
    if k is null then raise exception 'Number and agent must belong to the same company'; end if;
    new.purpose := k; -- a number serves exactly one product
  end if;
  return new;
end $$;

alter table public.voice_usage add column if not exists product text not null default 'inbound_receptionist' check (product in ('inbound_receptionist','outbound_jackie','first_on_the_door_legacy'));
alter table public.jackie_calls add column if not exists direction text not null default 'inbound' check (direction in ('inbound','outbound'));

create or replace function public.outbound_campaign_agent_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.agent_id is not null and not exists (select 1 from public.phone_agents where id = new.agent_id and company_id = new.company_id and kind = 'outbound') then
    raise exception 'Campaigns must use the company''s Jackie Outbound agent';
  end if;
  if new.caller_id is not null and not exists (select 1 from public.phone_numbers where phone_number = new.caller_id and company_id = new.company_id and status = 'assigned' and purpose = 'outbound') then
    raise exception 'Caller ID must be a number assigned to Jackie Outbound';
  end if;
  return new;
end $$;
create trigger outbound_campaign_agent_guard before insert or update on public.outbound_campaigns for each row execute function public.outbound_campaign_agent_guard();