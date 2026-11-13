CREATE OR REPLACE FUNCTION public.warranty_assessment_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.order_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.material_orders o WHERE o.id = NEW.order_id AND o.company_id = NEW.company_id AND o.job_rec_id = NEW.job_rec_id) THEN
    RAISE EXCEPTION 'The material order must belong to the same company and job';
  END IF;
  IF NEW.registration_status = 'manufacturer_confirmed' AND (NEW.outcome <> 'review_ready' OR nullif(trim(coalesce(NEW.registration_reference, '')), '') IS NULL) THEN
    RAISE EXCEPTION 'Manufacturer confirmation requires a review-ready assessment and an actual confirmation reference';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER warranty_assessment_guard BEFORE INSERT OR UPDATE ON public.warranty_assessments FOR EACH ROW EXECUTE FUNCTION public.warranty_assessment_guard();