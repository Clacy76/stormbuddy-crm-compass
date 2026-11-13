CREATE OR REPLACE FUNCTION public.keep_one_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- A parent company deletion cascades to memberships. The parent is already gone in
  -- that path, so the last-owner rule must not make the company itself undeletable.
  IF OLD.role = 'owner' AND (TG_OP = 'DELETE' OR NEW.role <> 'owner')
     AND EXISTS (SELECT 1 FROM public.companies WHERE id = OLD.company_id) THEN
    IF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = OLD.company_id AND role = 'owner' AND user_id <> OLD.user_id) THEN
      RAISE EXCEPTION 'A company needs at least one owner';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;