ALTER TABLE public.marketing_brand ADD COLUMN IF NOT EXISTS service_areas text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS services text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS approved_logos text[] NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'America/Chicago', ADD COLUMN IF NOT EXISTS proposed_package text;
ALTER TABLE public.marketing_brand ADD CONSTRAINT marketing_proposed_package CHECK (proposed_package IS NULL OR proposed_package IN ('starter','pro','growth'));
CREATE TABLE public.marketing_addon_entitlements (
 company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
 package text NOT NULL CHECK (package IN ('starter','pro','growth')),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','paused','canceled')),
 environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','live')),
 verified_event_id text UNIQUE,
 paid_through timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.marketing_addon_entitlements TO authenticated;
GRANT ALL ON public.marketing_addon_entitlements TO service_role;
ALTER TABLE public.marketing_addon_entitlements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "marketing entitlement read" ON public.marketing_addon_entitlements FOR SELECT TO authenticated USING (public.has_perm(company_id,'campaigns','view'));
ALTER TABLE public.marketing_content ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'manual', ADD COLUMN IF NOT EXISTS revision int NOT NULL DEFAULT 1, ADD COLUMN IF NOT EXISTS approved_revision int, ADD COLUMN IF NOT EXISTS approved_by uuid, ADD COLUMN IF NOT EXISTS approved_at timestamptz, ADD COLUMN IF NOT EXISTS review_checks jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN IF NOT EXISTS planned_at timestamptz, ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'America/Chicago', ADD COLUMN IF NOT EXISTS facts text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS ai_disclosure boolean NOT NULL DEFAULT false;
ALTER TABLE public.marketing_content ADD CONSTRAINT marketing_content_channel CHECK (channel IN ('manual','facebook','instagram','linkedin','gbp','review_response','seo'));
CREATE TABLE public.marketing_content_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
 content_id uuid NOT NULL REFERENCES public.marketing_content(id) ON DELETE CASCADE,
 revision int NOT NULL,
 snapshot jsonb NOT NULL,
 actor uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(content_id, revision)
);
GRANT SELECT ON public.marketing_content_versions TO authenticated;
GRANT ALL ON public.marketing_content_versions TO service_role;
ALTER TABLE public.marketing_content_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "marketing versions read" ON public.marketing_content_versions FOR SELECT TO authenticated USING (public.has_perm(company_id,'campaigns','view'));
CREATE TABLE public.marketing_ai_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
 actor uuid NOT NULL, request_key uuid NOT NULL, kind text NOT NULL, state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','completed','unknown','failed')),
 content_id uuid REFERENCES public.marketing_content(id), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(company_id,request_key)
);
GRANT SELECT ON public.marketing_ai_runs TO authenticated;
GRANT ALL ON public.marketing_ai_runs TO service_role;
ALTER TABLE public.marketing_ai_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "marketing AI usage read" ON public.marketing_ai_runs FOR SELECT TO authenticated USING (public.has_perm(company_id,'campaigns','view'));
CREATE OR REPLACE FUNCTION public.marketing_content_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE changed boolean;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.company_id IS DISTINCT FROM OLD.company_id OR NEW.id IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'Content identity cannot change'; END IF;
  changed := ROW(NEW.title,NEW.body,NEW.kind,NEW.channel,NEW.source,NEW.facts,NEW.ai_disclosure,NEW.planned_at,NEW.timezone) IS DISTINCT FROM ROW(OLD.title,OLD.body,OLD.kind,OLD.channel,OLD.source,OLD.facts,OLD.ai_disclosure,OLD.planned_at,OLD.timezone);
  NEW.revision := OLD.revision + CASE WHEN changed THEN 1 ELSE 0 END;
  IF changed THEN NEW.status:='draft'; NEW.approved_revision:=NULL; NEW.approved_by:=NULL; NEW.approved_at:=NULL; NEW.review_checks:='{}'::jsonb; END IF;
 ELSE
  NEW.revision:=1; NEW.status:='draft'; NEW.approved_revision:=NULL; NEW.approved_by:=NULL; NEW.approved_at:=NULL;
 END IF;
 IF NEW.status='approved' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM 'approved') THEN
  IF NOT public.has_company_role(NEW.company_id,ARRAY['owner','office']) OR NOT public.has_perm(NEW.company_id,'campaigns','edit') THEN RAISE EXCEPTION 'Owner or office approval required'; END IF;
  IF NOT (NEW.review_checks @> '{"facts":true,"rights":true,"privacy":true,"platform":true,"disclosure":true}'::jsonb) THEN RAISE EXCEPTION 'All content review checks are required'; END IF;
  IF NEW.source='stormy' AND NOT NEW.ai_disclosure THEN RAISE EXCEPTION 'AI disclosure acknowledgement required'; END IF;
  IF NEW.body ~* '(guaranteed.{0,20}(rank|traffic|lead)|number one on google|fake testimonial|act now.{0,30}storm)' THEN RAISE EXCEPTION 'Misleading claim requires correction'; END IF;
  IF NEW.body ~* '(hail|tornado|storm hit|wind damage)' AND length(trim(NEW.facts))<20 THEN RAISE EXCEPTION 'Verified weather evidence required'; END IF;
  NEW.approved_revision:=NEW.revision; NEW.approved_by:=auth.uid(); NEW.approved_at:=now();
 ELSIF NEW.status IS DISTINCT FROM 'approved' THEN
  NEW.approved_revision:=NULL; NEW.approved_by:=NULL; NEW.approved_at:=NULL;
 ELSIF TG_OP='UPDATE' THEN
  NEW.approved_revision:=OLD.approved_revision; NEW.approved_by:=OLD.approved_by; NEW.approved_at:=OLD.approved_at; NEW.review_checks:=OLD.review_checks;
 END IF;
 IF TG_OP='UPDATE' THEN NEW.created_by:=OLD.created_by; ELSE NEW.created_by:=auth.uid(); END IF;
 NEW.updated_at:=now();
 RETURN NEW;
END $$;
CREATE TRIGGER marketing_content_guard BEFORE INSERT OR UPDATE ON public.marketing_content FOR EACH ROW EXECUTE FUNCTION public.marketing_content_guard();
CREATE OR REPLACE FUNCTION public.marketing_content_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' OR NEW.revision IS DISTINCT FROM OLD.revision THEN
  INSERT INTO public.marketing_content_versions(company_id,content_id,revision,snapshot,actor) VALUES(NEW.company_id,NEW.id,NEW.revision,to_jsonb(NEW),auth.uid());
 END IF;
 INSERT INTO public.marketing_events(company_id,actor,action,entity,entity_id,detail) VALUES(NEW.company_id,auth.uid(),CASE WHEN NEW.status='approved' THEN 'content_approved' WHEN NEW.status='archived' THEN 'content_canceled' ELSE 'content_revision' END,'marketing_content',NEW.id::text,jsonb_build_object('revision',NEW.revision,'status',NEW.status));
 RETURN NEW;
END $$;
CREATE TRIGGER marketing_content_history AFTER INSERT OR UPDATE ON public.marketing_content FOR EACH ROW EXECUTE FUNCTION public.marketing_content_history();
INSERT INTO public.marketing_content_versions(company_id,content_id,revision,snapshot,actor) SELECT company_id,id,revision,to_jsonb(c),created_by FROM public.marketing_content c ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION public.reserve_marketing_ai(_company uuid,_request uuid,_kind text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.marketing_addon_entitlements; count_used int; run_id uuid; lim int;
BEGIN
 IF NOT public.has_perm(_company,'campaigns','edit') THEN RAISE EXCEPTION 'Marketing edit permission required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(_company::text));
 SELECT * INTO e FROM public.marketing_addon_entitlements WHERE company_id=_company;
 IF e.status IS DISTINCT FROM 'active' OR e.environment IS DISTINCT FROM 'live' OR e.verified_event_id IS NULL OR e.paid_through IS NULL OR e.paid_through<=now() THEN RAISE EXCEPTION 'Verified active Stormy Marketing add-on required; no charge or AI run started'; END IF;
 IF _kind='blog' THEN
  lim:=CASE e.package WHEN 'starter' THEN 2 WHEN 'pro' THEN 4 ELSE NULL END;
  IF lim IS NULL THEN RAISE EXCEPTION 'Growth blog allowance requires owner configuration'; END IF;
  SELECT count(*) INTO count_used FROM public.marketing_ai_runs WHERE company_id=_company AND kind='blog' AND state IN ('reserved','completed','unknown') AND created_at>=date_trunc('month',now());
  IF count_used>=lim THEN RAISE EXCEPTION 'Monthly blog draft allowance reached'; END IF;
 END IF;
 INSERT INTO public.marketing_ai_runs(company_id,actor,request_key,kind) VALUES(_company,auth.uid(),_request,_kind) RETURNING id INTO run_id;
 RETURN run_id;
END $$;
REVOKE ALL ON FUNCTION public.reserve_marketing_ai(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reserve_marketing_ai(uuid,uuid,text) TO authenticated;
