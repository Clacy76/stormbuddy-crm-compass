ALTER TABLE public.estimates ADD COLUMN IF NOT EXISTS reviewed_by uuid;
ALTER TABLE public.estimates ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE public.estimates ADD COLUMN IF NOT EXISTS review_note text;
ALTER TABLE public.estimates DROP CONSTRAINT IF EXISTS estimates_status_check;
ALTER TABLE public.estimates ADD CONSTRAINT estimates_status_check CHECK (status IN ('draft','completed'));

CREATE OR REPLACE FUNCTION public.estimate_completeness(d jsonb)
RETURNS text[] LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE missing text[] := '{}'; item jsonb; material numeric := 0; base numeric := 0; waste numeric; markup numeric; subtotal numeric; discount numeric; taxable numeric; tax numeric; total numeric; k text; decision jsonb;
BEGIN
  IF nullif(trim(coalesce(d->>'title','')),'') IS NULL THEN missing := array_append(missing,'title'); END IF;
  IF nullif(trim(coalesce(d#>>'{scope,trade}','')),'') IS NULL THEN missing := array_append(missing,'trade'); END IF;
  IF coalesce(d#>>'{scope,projectType}','retail') = 'insurance' AND nullif(trim(coalesce(d#>>'{scope,claimNo}','')),'') IS NULL AND nullif(trim(coalesce(d#>>'{scope,insuranceNote}','')),'') IS NULL THEN missing := array_append(missing,'insurance_reference'); END IF;
  IF coalesce(d#>>'{measurement,mode}','unset') = 'unset' THEN missing := array_append(missing,'measurement_mode'); END IF;
  IF coalesce(d#>>'{measurement,mode}','unset') <> 'unset' AND coalesce((d#>'{measurement,confirmed}')::boolean,false) IS NOT TRUE THEN missing := array_append(missing,'measurement_confirmation'); END IF;
  IF d#>>'{measurement,mode}' = 'saved' THEN
    IF (d#>>'{scope,trade}'='roofing' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(d->'measurementRefs','[]'::jsonb)) r WHERE r->>'kind'='roof')) OR (d#>>'{scope,trade}'='siding' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(d->'measurementRefs','[]'::jsonb)) r WHERE r->>'kind' IN ('siding','wall'))) OR (coalesce(d#>>'{scope,trade}','') NOT IN ('roofing','siding') AND jsonb_array_length(coalesce(d->'measurementRefs','[]'::jsonb))=0) THEN missing := array_append(missing,'measurement_reference'); END IF;
  ELSIF d#>>'{measurement,mode}' = 'manual' THEN
    IF nullif(trim(coalesce(d#>>'{measurement,source}','')),'') IS NULL THEN missing := array_append(missing,'measurement_source'); END IF;
    IF nullif(trim(coalesce(d#>>'{measurement,measuredAt}','')),'') IS NULL THEN missing := array_append(missing,'measurement_date'); END IF;
  ELSIF d#>>'{measurement,mode}' = 'na' AND nullif(trim(coalesce(d#>>'{measurement,naReason}','')),'') IS NULL THEN missing := array_append(missing,'measurement_na'); END IF;
  IF nullif(trim(coalesce(d#>>'{scope,workScope}','')),'') IS NULL THEN missing := array_append(missing,'work_scope'); END IF;
  IF d#>>'{photos,mode}' = 'attached' AND jsonb_array_length(coalesce(d#>'{photos,ids}','[]'::jsonb))=0 THEN missing := array_append(missing,'photos'); END IF;
  IF d#>>'{photos,mode}' = 'unavailable' AND nullif(trim(coalesce(d#>>'{photos,note}','')),'') IS NULL THEN missing := array_append(missing,'photo_explanation'); END IF;
  IF jsonb_array_length(coalesce(d->'items','[]'::jsonb))=0 THEN missing := array_append(missing,'line_items'); END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(coalesce(d->'items','[]'::jsonb)) LOOP
    IF nullif(trim(coalesce(item->>'desc','')),'') IS NULL THEN missing := array_append(missing,'line_description'); END IF;
    IF coalesce((item->>'qty')::numeric,0)<=0 THEN missing := array_append(missing,'line_quantity'); END IF;
    IF nullif(trim(coalesce(item->>'unit','')),'') IS NULL THEN missing := array_append(missing,'line_unit'); END IF;
    material := material+round(coalesce((item->>'qty')::numeric,0)*coalesce((item->>'materialPrice')::numeric,0),2);
    base := base+round(coalesce((item->>'qty')::numeric,0)*round(coalesce((item->>'materialPrice')::numeric,0)+coalesce((item->>'laborPrice')::numeric,0),2),2);
  END LOOP;
  IF coalesce(d#>>'{materials,mode}','items')='items' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(d->'items','[]'::jsonb)) i WHERE coalesce((i->>'materialPrice')::numeric,0)>0) THEN missing := array_append(missing,'material_prices'); END IF;
  IF d#>>'{materials,mode}'='na' AND nullif(trim(coalesce(d#>>'{materials,naReason}','')),'') IS NULL THEN missing := array_append(missing,'material_na'); END IF;
  IF coalesce(d#>>'{labor,mode}','items')='items' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(d->'items','[]'::jsonb)) i WHERE coalesce((i->>'laborPrice')::numeric,0)>0) THEN missing := array_append(missing,'labor_prices'); END IF;
  IF d#>>'{labor,mode}'='na' AND nullif(trim(coalesce(d#>>'{labor,naReason}','')),'') IS NULL THEN missing := array_append(missing,'labor_na'); END IF;
  FOREACH k IN ARRAY ARRAY['tearOff','disposal','access','permits','other'] LOOP
    decision := d#>ARRAY['costs',k];
    IF coalesce(decision->>'status','unset') NOT IN ('included','na') THEN missing := array_append(missing,'cost_'||k); END IF;
    IF decision->>'status'='included' AND nullif(trim(coalesce(decision->>'note','')),'') IS NULL THEN missing := array_append(missing,'cost_note_'||k); END IF;
  END LOOP;
  material:=round(material,2); base:=round(base,2); waste:=round(material*coalesce((d->>'wastePct')::numeric,0)/100,2); markup:=round((base+waste)*coalesce((d->>'markupPct')::numeric,0)/100,2); subtotal:=round(base+waste+markup,2); discount:=least(coalesce((d->>'discount')::numeric,0),subtotal); taxable:=round(subtotal-discount,2); tax:=round(taxable*coalesce((d->>'taxPct')::numeric,0)/100,2); total:=round(taxable+tax,2);
  IF coalesce(d#>>'{tax,mode}','unset')='unset' THEN missing := array_append(missing,'tax_decision'); END IF;
  IF d#>>'{tax,mode}'='na' AND nullif(trim(coalesce(d#>>'{tax,note}','')),'') IS NULL THEN missing := array_append(missing,'tax_na'); END IF;
  IF total=0 AND nullif(trim(coalesce(d->>'zeroTotalReason','')),'') IS NULL THEN missing := array_append(missing,'zero_total'); END IF;
  IF nullif(trim(coalesce(d->>'assumptions','')),'') IS NULL THEN missing := array_append(missing,'assumptions'); END IF;
  RETURN missing;
END $$;

CREATE OR REPLACE FUNCTION public.estimate_record_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT public.row_allowed(NEW.company_id,'proposals','edit',NEW.created_by,ARRAY[]::uuid[]) THEN RAISE EXCEPTION 'Estimate permission required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.crm_records r WHERE r.company_id=NEW.company_id AND r.kind='leads' AND r.rec_id=NEW.lead_rec_id AND public.row_allowed(r.company_id,'leads','view',r.owner_id,r.assignees)) THEN RAISE EXCEPTION 'Lead is not available in your access'; END IF;
  IF NEW.job_rec_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.crm_records r WHERE r.company_id=NEW.company_id AND r.kind='jobs' AND r.rec_id=NEW.job_rec_id) THEN RAISE EXCEPTION 'Job must belong to the same company'; END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW.company_id<>OLD.company_id OR NEW.created_by<>OLD.created_by OR NEW.lead_rec_id<>OLD.lead_rec_id THEN RAISE EXCEPTION 'Estimate company, creator and lead are immutable'; END IF;
    IF OLD.status='completed' AND NEW.details IS DISTINCT FROM OLD.details AND NEW.status<>'draft' THEN RAISE EXCEPTION 'Edited estimates must return to draft'; END IF;
    IF NEW.status='draft' AND OLD.status='completed' THEN NEW.reviewed_by:=NULL; NEW.reviewed_at:=NULL; NEW.review_note:=NULL; END IF;
  END IF;
  IF NEW.status='completed' THEN
    IF current_setting('estimate.completion',true) IS DISTINCT FROM 'allowed' THEN RAISE EXCEPTION 'Use reviewed estimate completion'; END IF;
    IF array_length(public.estimate_completeness(NEW.details),1) IS NOT NULL THEN RAISE EXCEPTION 'Estimate checklist is incomplete'; END IF;
    IF NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR nullif(trim(coalesce(NEW.review_note,'')),'') IS NULL THEN RAISE EXCEPTION 'Human review is required'; END IF;
  END IF;
  NEW.updated_at:=now(); RETURN NEW;
END $$;

DROP POLICY IF EXISTS "edit allowed estimates" ON public.estimates;
CREATE POLICY "edit allowed estimates" ON public.estimates FOR UPDATE TO authenticated USING (public.row_allowed(company_id,'proposals','edit',created_by,ARRAY[]::uuid[])) WITH CHECK (status='draft' AND public.row_allowed(company_id,'proposals','edit',created_by,ARRAY[]::uuid[]));

CREATE OR REPLACE FUNCTION public.complete_estimate(p_estimate uuid,p_review_note text)
RETURNS public.estimates LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.estimates; missing text[]; ref jsonb; photo_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF length(trim(coalesce(p_review_note,'')))<3 THEN RAISE EXCEPTION 'Explicit review is required'; END IF;
  SELECT * INTO e FROM public.estimates WHERE id=p_estimate FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Estimate not found'; END IF;
  IF NOT public.row_allowed(e.company_id,'proposals','edit',e.created_by,ARRAY[]::uuid[]) OR NOT EXISTS(SELECT 1 FROM public.crm_records r WHERE r.company_id=e.company_id AND r.kind='leads' AND r.rec_id=e.lead_rec_id AND public.row_allowed(r.company_id,'leads','view',r.owner_id,r.assignees)) THEN RAISE EXCEPTION 'Estimate permission required'; END IF;
  missing:=public.estimate_completeness(e.details);
  IF coalesce(array_length(missing,1),0)>0 THEN RAISE EXCEPTION 'Estimate incomplete: %',array_to_string(missing,', '); END IF;
  IF e.details#>>'{measurement,mode}'='saved' THEN
    FOR ref IN SELECT value FROM jsonb_array_elements(e.details->'measurementRefs') LOOP
      IF ref->>'kind'='roof' AND NOT EXISTS(SELECT 1 FROM public.roof_measurements m WHERE m.id=(ref->>'id')::uuid AND m.company_id=e.company_id AND m.lead_rec_id=e.lead_rec_id AND m.status='done') THEN RAISE EXCEPTION 'Saved roof measurement is not available for this lead'; END IF;
      IF ref->>'kind'<>'roof' AND NOT EXISTS(SELECT 1 FROM public.exterior_measurements m WHERE m.id=(ref->>'id')::uuid AND m.company_id=e.company_id AND m.lead_rec_id=e.lead_rec_id AND m.kind=(ref->>'kind')) THEN RAISE EXCEPTION 'Saved exterior measurement is not available for this lead'; END IF;
    END LOOP;
  END IF;
  IF e.details#>>'{photos,mode}'='attached' THEN
    SELECT count(DISTINCT p.id) INTO photo_count FROM public.lead_photos p WHERE p.company_id=e.company_id AND p.lead_rec_id=e.lead_rec_id AND p.id IN(SELECT (value)::uuid FROM jsonb_array_elements_text(e.details#>'{photos,ids}'));
    IF photo_count<>jsonb_array_length(e.details#>'{photos,ids}') THEN RAISE EXCEPTION 'Every attached photo must belong to this lead'; END IF;
  END IF;
  PERFORM set_config('estimate.completion','allowed',true);
  UPDATE public.estimates SET status='completed',reviewed_by=auth.uid(),reviewed_at=now(),review_note=trim(p_review_note) WHERE id=e.id RETURNING * INTO e;
  RETURN e;
END $$;
REVOKE ALL ON FUNCTION public.complete_estimate(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_estimate(uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.proposal_estimate_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE e public.estimates;
BEGIN
  IF NEW.source_estimate_id IS NOT NULL THEN
    SELECT * INTO e FROM public.estimates WHERE id=NEW.source_estimate_id;
    IF NOT FOUND OR e.company_id<>NEW.company_id OR e.lead_rec_id IS DISTINCT FROM NEW.lead_rec_id OR e.status<>'completed' OR e.reviewed_by IS NULL THEN RAISE EXCEPTION 'Proposal source must be a completed reviewed estimate for the same lead and company'; END IF;
    IF coalesce(array_length(public.estimate_completeness(e.details),1),0)>0 THEN RAISE EXCEPTION 'Proposal source checklist is incomplete'; END IF;
  END IF;
  RETURN NEW;
END $$;