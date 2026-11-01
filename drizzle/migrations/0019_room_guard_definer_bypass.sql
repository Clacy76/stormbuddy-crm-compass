CREATE OR REPLACE FUNCTION public.room_member_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- Only direct API edits are limited; trusted invite functions run as the owner.
  IF current_user = 'authenticated' AND NOT public.room_admin(NEW.room_id) THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.role IS DISTINCT FROM OLD.role OR NEW.room_id IS DISTINCT FROM OLD.room_id
       OR NEW.token_hash IS DISTINCT FROM OLD.token_hash OR NEW.joined_at IS DISTINCT FROM OLD.joined_at
       OR (NEW.revoked_at IS DISTINCT FROM OLD.revoked_at AND NEW.revoked_at IS NULL) THEN
      RAISE EXCEPTION 'Not allowed';
    END IF;
  END IF;
  RETURN NEW;
END $$;