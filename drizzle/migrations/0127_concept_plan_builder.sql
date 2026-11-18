CREATE TABLE public.concept_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_rec_id text,
  created_by uuid NOT NULL,
  title text NOT NULL,
  latest_revision integer NOT NULL DEFAULT 0,
  latest_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.concept_plans TO authenticated;
GRANT ALL ON public.concept_plans TO service_role;
ALTER TABLE public.concept_plans ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.concept_plan_allowed(_company uuid, _lead text, _owner uuid, _action text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.row_allowed(_company, 'proposals', _action, _owner, ARRAY[]::uuid[])
    AND (_lead IS NULL OR EXISTS (
      SELECT 1 FROM public.crm_records r
      WHERE r.company_id=_company AND r.kind='leads' AND r.rec_id=_lead
        AND public.row_allowed(_company, 'leads', _action, r.owner_id, r.assignees)
    ));
$$;
REVOKE ALL ON FUNCTION public.concept_plan_allowed(uuid,text,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.concept_plan_allowed(uuid,text,uuid,text) TO authenticated;

CREATE POLICY "read permitted concept plans" ON public.concept_plans FOR SELECT TO authenticated
  USING (public.concept_plan_allowed(company_id,lead_rec_id,created_by,'view'));
CREATE POLICY "create permitted concept plans" ON public.concept_plans FOR INSERT TO authenticated
  WITH CHECK (created_by=auth.uid() AND public.concept_plan_allowed(company_id,lead_rec_id,created_by,'create'));
CREATE POLICY "edit permitted concept plans" ON public.concept_plans FOR UPDATE TO authenticated
  USING (public.concept_plan_allowed(company_id,lead_rec_id,created_by,'edit'))
  WITH CHECK (public.concept_plan_allowed(company_id,lead_rec_id,created_by,'edit'));
CREATE INDEX concept_plans_company_updated ON public.concept_plans(company_id,updated_at DESC);
CREATE INDEX concept_plans_lead ON public.concept_plans(company_id,lead_rec_id);

CREATE TABLE public.concept_plan_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.concept_plans(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  data jsonb NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(plan_id,revision)
);
GRANT SELECT ON public.concept_plan_revisions TO authenticated;
GRANT ALL ON public.concept_plan_revisions TO service_role;
ALTER TABLE public.concept_plan_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read permitted concept revisions" ON public.concept_plan_revisions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.concept_plans p WHERE p.id=plan_id AND p.company_id=concept_plan_revisions.company_id AND public.concept_plan_allowed(p.company_id,p.lead_rec_id,p.created_by,'view')));
CREATE INDEX concept_plan_revisions_plan ON public.concept_plan_revisions(plan_id,revision DESC);

CREATE OR REPLACE FUNCTION public.save_concept_plan_revision(_plan uuid, _data jsonb, _summary jsonb, _base_revision integer)
RETURNS public.concept_plan_revisions LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE parent public.concept_plans; next_revision integer; saved public.concept_plan_revisions;
BEGIN
  SELECT * INTO parent FROM public.concept_plans WHERE id=_plan FOR UPDATE;
  IF NOT FOUND OR NOT public.concept_plan_allowed(parent.company_id,parent.lead_rec_id,parent.created_by,'edit') THEN
    RAISE EXCEPTION 'Plan not found or you cannot edit it';
  END IF;
  IF parent.latest_revision <> _base_revision THEN
    RAISE EXCEPTION 'This plan changed in another session. Reload its latest revision before saving.';
  END IF;
  next_revision := parent.latest_revision + 1;
  INSERT INTO public.concept_plan_revisions(plan_id,company_id,revision,data,created_by)
    VALUES (_plan,parent.company_id,next_revision,_data,auth.uid()) RETURNING * INTO saved;
  UPDATE public.concept_plans SET latest_revision=next_revision,latest_summary=_summary,updated_at=now() WHERE id=_plan;
  RETURN saved;
END;
$$;
REVOKE ALL ON FUNCTION public.save_concept_plan_revision(uuid,jsonb,jsonb,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_concept_plan_revision(uuid,jsonb,jsonb,integer) TO authenticated;

CREATE TABLE public.concept_plan_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.concept_plans(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  original_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/png','image/jpeg','image/webp','application/pdf')),
  byte_size integer NOT NULL,
  page_number integer NOT NULL DEFAULT 1 CHECK (page_number=1),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.concept_plan_files TO authenticated;
GRANT ALL ON public.concept_plan_files TO service_role;
ALTER TABLE public.concept_plan_files ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read permitted concept files" ON public.concept_plan_files FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.concept_plans p WHERE p.id=plan_id AND p.company_id=concept_plan_files.company_id AND public.concept_plan_allowed(p.company_id,p.lead_rec_id,p.created_by,'view')));
CREATE POLICY "add permitted concept files" ON public.concept_plan_files FOR INSERT TO authenticated
  WITH CHECK (created_by=auth.uid() AND EXISTS (SELECT 1 FROM public.concept_plans p WHERE p.id=plan_id AND p.company_id=concept_plan_files.company_id AND public.concept_plan_allowed(p.company_id,p.lead_rec_id,p.created_by,'edit')));
CREATE INDEX concept_plan_files_plan ON public.concept_plan_files(plan_id,created_at DESC);