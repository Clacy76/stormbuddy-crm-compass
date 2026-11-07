alter table public.sandbox_invites add column if not exists partner text not null default 'QXO' check (partner in ('QXO','SRS','ABC'));
alter table public.sandbox_users add column if not exists partner text not null default 'QXO' check (partner in ('QXO','SRS','ABC'));

create or replace function public.sandbox_invite_code_prefix() returns trigger language plpgsql as $$
begin
  if new.code like 'QXO-%' and new.partner <> 'QXO' then new.code := new.partner || substr(new.code, 4); end if;
  return new;
end $$;
drop trigger if exists sandbox_invite_code_prefix on public.sandbox_invites;
create trigger sandbox_invite_code_prefix before insert on public.sandbox_invites for each row execute function public.sandbox_invite_code_prefix();

CREATE OR REPLACE FUNCTION public.accept_sandbox_invite(_code text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.sandbox_invites; cid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO inv FROM public.sandbox_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL OR inv.used_by IS NOT NULL OR inv.expires_at < now() THEN RAISE EXCEPTION 'That demo code is invalid, used or expired'; END IF;
  IF EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid()) OR public.is_super_admin() THEN
    RAISE EXCEPTION 'Use a separate new login for the demo. This account already belongs to a real company.';
  END IF;
  INSERT INTO public.companies (name, created_by, is_sandbox) VALUES (inv.partner || ' Demo — ' || inv.rep_name, auth.uid(), true) RETURNING id INTO cid;
  INSERT INTO public.sandbox_users (user_id, company_id, rep_name, partner) VALUES (auth.uid(), cid, inv.rep_name, inv.partner);
  INSERT INTO public.company_members (company_id, user_id, role) VALUES (cid, auth.uid(), 'owner');
  UPDATE public.sandbox_invites SET used_by = auth.uid(), used_at = now(), company_id = cid WHERE code = inv.code;
  RETURN cid;
END $$;