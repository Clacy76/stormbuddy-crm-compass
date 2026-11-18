CREATE OR REPLACE FUNCTION public.commit_concept_plan(
  _plan uuid,
  _company uuid,
  _lead text,
  _title text,
  _data jsonb,
  _summary jsonb,
  _base_revision integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  parent public.concept_plans;
  saved public.concept_plan_revisions;
  next_revision integer;
BEGIN
  IF auth.uid() IS NULL OR length(btrim(_title)) = 0 OR length(_title) > 160 OR _base_revision < 0 THEN
    RAISE EXCEPTION 'Invalid plan save';
  END IF;

  IF _plan IS NULL THEN
    IF _base_revision <> 0 OR NOT public.concept_plan_allowed(_company,_lead,auth.uid(),'create') THEN
      RAISE EXCEPTION 'Plan not found or you cannot create it';
    END IF;
    INSERT INTO public.concept_plans(company_id,lead_rec_id,created_by,title)
      VALUES (_company,_lead,auth.uid(),_title) RETURNING * INTO parent;
  ELSE
    SELECT * INTO parent FROM public.concept_plans WHERE id=_plan AND company_id=_company FOR UPDATE;
    IF NOT FOUND OR NOT public.concept_plan_allowed(parent.company_id,parent.lead_rec_id,parent.created_by,'edit') THEN
      RAISE EXCEPTION 'Plan not found or you cannot edit it';
    END IF;
    IF parent.latest_revision <> _base_revision THEN
      RAISE EXCEPTION 'This plan changed in another session. Reload its latest revision before saving.';
    END IF;
    IF NOT public.concept_plan_allowed(parent.company_id,_lead,parent.created_by,'edit') THEN
      RAISE EXCEPTION 'You cannot link this plan to the selected lead';
    END IF;
    UPDATE public.concept_plans SET title=_title,lead_rec_id=_lead WHERE id=parent.id RETURNING * INTO parent;
  END IF;

  next_revision := parent.latest_revision + 1;
  INSERT INTO public.concept_plan_revisions(plan_id,company_id,revision,data,created_by)
    VALUES (parent.id,parent.company_id,next_revision,_data,auth.uid()) RETURNING * INTO saved;
  UPDATE public.concept_plans
    SET latest_revision=next_revision,latest_summary=_summary,updated_at=now()
    WHERE id=parent.id RETURNING * INTO parent;

  RETURN jsonb_build_object('plan',to_jsonb(parent),'revision',to_jsonb(saved));
END;
$$;
REVOKE ALL ON FUNCTION public.commit_concept_plan(uuid,uuid,text,text,jsonb,jsonb,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.commit_concept_plan(uuid,uuid,text,text,jsonb,jsonb,integer) TO authenticated;