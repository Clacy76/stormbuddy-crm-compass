CREATE TABLE public.wishes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  submitter_email text,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  problem text NOT NULL CHECK (char_length(problem) BETWEEN 3 AND 2000),
  benefit text NOT NULL DEFAULT '' CHECK (char_length(benefit) <= 1000),
  screenshot_path text,
  share_opt_in boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','reviewing','planned','building','released','not_planned')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wishes_company_idx ON public.wishes(company_id);
CREATE INDEX wishes_user_idx ON public.wishes(user_id);
GRANT SELECT, INSERT ON public.wishes TO authenticated;
GRANT ALL ON public.wishes TO service_role;
ALTER TABLE public.wishes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS(SELECT 1 FROM public.platform_roles WHERE user_id=auth.uid() AND role='super_admin') $$;

CREATE POLICY "Submit own wish" ON public.wishes FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_member(company_id));
CREATE POLICY "Read own wishes" ON public.wishes FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

CREATE OR REPLACE FUNCTION public.wish_insert_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  NEW.user_id := auth.uid();
  NEW.status := 'received';
  NEW.submitter_email := (SELECT email FROM auth.users WHERE id = auth.uid());
  NEW.created_at := now(); NEW.updated_at := now();
  IF NEW.screenshot_path IS NOT NULL AND NEW.screenshot_path NOT LIKE NEW.company_id::text || '/' || auth.uid()::text || '/%' THEN
    RAISE EXCEPTION 'Invalid screenshot path';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER wish_insert_guard BEFORE INSERT ON public.wishes FOR EACH ROW EXECUTE FUNCTION public.wish_insert_guard();

CREATE TABLE public.wish_reviews (
  wish_id uuid PRIMARY KEY REFERENCES public.wishes(id) ON DELETE CASCADE,
  priority integer NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 5),
  duplicate_of uuid REFERENCES public.wishes(id) ON DELETE SET NULL,
  internal_notes text NOT NULL DEFAULT '',
  board_visible boolean NOT NULL DEFAULT false,
  public_title text,
  public_summary text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT SELECT ON public.wish_reviews TO authenticated;
GRANT ALL ON public.wish_reviews TO service_role;
ALTER TABLE public.wish_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admin reads reviews" ON public.wish_reviews FOR SELECT TO authenticated USING (public.is_super_admin());

CREATE TABLE public.wish_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wish_id uuid NOT NULL REFERENCES public.wishes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  status text NOT NULL,
  message text NOT NULL DEFAULT '',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wish_updates_user_idx ON public.wish_updates(user_id, read_at);
GRANT SELECT, UPDATE ON public.wish_updates TO authenticated;
GRANT ALL ON public.wish_updates TO service_role;
ALTER TABLE public.wish_updates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own wish updates" ON public.wish_updates FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_super_admin());
CREATE POLICY "Mark own updates read" ON public.wish_updates FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
REVOKE UPDATE ON public.wish_updates FROM authenticated;
GRANT UPDATE (read_at) ON public.wish_updates TO authenticated;

CREATE TABLE public.wish_votes (
  wish_id uuid NOT NULL REFERENCES public.wishes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (wish_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.wish_votes TO authenticated;
GRANT ALL ON public.wish_votes TO service_role;
ALTER TABLE public.wish_votes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own votes" ON public.wish_votes FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Vote on board ideas" ON public.wish_votes FOR INSERT TO authenticated WITH CHECK (
  user_id = auth.uid() AND public.has_app_access() AND EXISTS (
    SELECT 1 FROM public.wishes w JOIN public.wish_reviews r ON r.wish_id = w.id
    WHERE w.id = wish_id AND w.share_opt_in AND r.board_visible AND r.public_title IS NOT NULL));
CREATE POLICY "Remove own vote" ON public.wish_votes FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Shared board: only admin-curated public text from opted-in ideas; never company, submitter or original text.
CREATE OR REPLACE FUNCTION public.wishbox_board() RETURNS TABLE(id uuid, title text, summary text, status text, votes bigint, voted boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT w.id, r.public_title, coalesce(r.public_summary,''), w.status,
    (SELECT count(*) FROM public.wish_votes v WHERE v.wish_id = w.id),
    EXISTS(SELECT 1 FROM public.wish_votes v WHERE v.wish_id = w.id AND v.user_id = auth.uid())
  FROM public.wishes w JOIN public.wish_reviews r ON r.wish_id = w.id
  WHERE public.has_app_access() AND w.share_opt_in AND r.board_visible AND r.public_title IS NOT NULL AND r.duplicate_of IS NULL
  ORDER BY 5 DESC, w.created_at DESC LIMIT 100 $$;
REVOKE ALL ON FUNCTION public.wishbox_board() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wishbox_board() TO authenticated;

CREATE OR REPLACE FUNCTION public.wishbox_review(_wish uuid, _status text, _priority integer, _duplicate_of uuid, _notes text, _board boolean, _public_title text, _public_summary text, _message text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w public.wishes;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super admin required'; END IF;
  SELECT * INTO w FROM public.wishes WHERE id = _wish FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wish not found'; END IF;
  IF _status NOT IN ('received','reviewing','planned','building','released','not_planned') THEN RAISE EXCEPTION 'Invalid status'; END IF;
  IF _duplicate_of = _wish THEN RAISE EXCEPTION 'A wish cannot duplicate itself'; END IF;
  IF _board AND (NOT w.share_opt_in OR coalesce(trim(_public_title),'') = '') THEN RAISE EXCEPTION 'Board needs submitter opt-in and a public title'; END IF;
  INSERT INTO public.wish_reviews(wish_id, priority, duplicate_of, internal_notes, board_visible, public_title, public_summary, updated_at, updated_by)
  VALUES (_wish, _priority, _duplicate_of, coalesce(_notes,''), _board, nullif(trim(_public_title),''), nullif(trim(_public_summary),''), now(), auth.uid())
  ON CONFLICT (wish_id) DO UPDATE SET priority=excluded.priority, duplicate_of=excluded.duplicate_of, internal_notes=excluded.internal_notes,
    board_visible=excluded.board_visible, public_title=excluded.public_title, public_summary=excluded.public_summary, updated_at=now(), updated_by=auth.uid();
  IF w.status <> _status OR coalesce(trim(_message),'') <> '' THEN
    UPDATE public.wishes SET status=_status, updated_at=now() WHERE id=_wish;
    INSERT INTO public.wish_updates(wish_id, user_id, status, message) VALUES (_wish, w.user_id, _status, left(coalesce(trim(_message),''), 1000));
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.wishbox_review(uuid,text,integer,uuid,text,boolean,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wishbox_review(uuid,text,integer,uuid,text,boolean,text,text,text) TO authenticated;

CREATE POLICY "wishbox upload own" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id='wishbox' AND (storage.foldername(name))[2] = auth.uid()::text AND public.is_member(((storage.foldername(name))[1])::uuid));
CREATE POLICY "wishbox read own or admin" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id='wishbox' AND ((storage.foldername(name))[2] = auth.uid()::text OR public.is_super_admin()));