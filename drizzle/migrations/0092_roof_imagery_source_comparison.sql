ALTER TABLE public.roof_measurements
  ADD COLUMN visual_source jsonb;

COMMENT ON COLUMN public.roof_measurements.visual_source IS 'Visual/tracing source snapshot for this correction only; numerical Google Solar provenance remains in provider/source_raw and is never relabeled by source switching.';

CREATE TABLE public.roof_imagery_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  source_measurement_id uuid NOT NULL REFERENCES public.roof_measurements(id),
  uploaded_by uuid NOT NULL,
  storage_path text NOT NULL UNIQUE,
  original_name text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL,
  pixel_width integer NOT NULL,
  pixel_height integer NOT NULL,
  capture_date date,
  scale_description text,
  projection text,
  attribution text NOT NULL,
  permission_confirmed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roof_imagery_references TO authenticated;
GRANT ALL ON public.roof_imagery_references TO service_role;
ALTER TABLE public.roof_imagery_references ENABLE ROW LEVEL SECURITY;
CREATE POLICY "measurement viewers read imagery references" ON public.roof_imagery_references FOR SELECT TO authenticated USING (public.has_perm(company_id,'leads','view'));
CREATE POLICY "measurement editors add imagery references" ON public.roof_imagery_references FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'leads','edit') AND uploaded_by = auth.uid() AND permission_confirmed = true);
CREATE POLICY "measurement editors delete imagery references" ON public.roof_imagery_references FOR DELETE TO authenticated USING (public.has_perm(company_id,'leads','edit'));

CREATE TABLE public.roof_imagery_workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  source_measurement_id uuid NOT NULL UNIQUE REFERENCES public.roof_measurements(id),
  selected_provider text NOT NULL DEFAULT 'google_maps',
  selected_reference_id uuid REFERENCES public.roof_imagery_references(id),
  coverage_review text NOT NULL DEFAULT 'not_reviewed',
  calibration jsonb,
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT roof_imagery_provider_check CHECK (selected_provider IN ('google_maps','upload')),
  CONSTRAINT roof_imagery_coverage_check CHECK (coverage_review IN ('not_reviewed','complete','partial','obstructed'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roof_imagery_workspaces TO authenticated;
GRANT ALL ON public.roof_imagery_workspaces TO service_role;
ALTER TABLE public.roof_imagery_workspaces ENABLE ROW LEVEL SECURITY;
CREATE POLICY "measurement viewers read imagery workspaces" ON public.roof_imagery_workspaces FOR SELECT TO authenticated USING (public.has_perm(company_id,'leads','view'));
CREATE POLICY "measurement editors add imagery workspaces" ON public.roof_imagery_workspaces FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'leads','edit') AND updated_by = auth.uid());
CREATE POLICY "measurement editors update imagery workspaces" ON public.roof_imagery_workspaces FOR UPDATE TO authenticated USING (public.has_perm(company_id,'leads','edit')) WITH CHECK (public.has_perm(company_id,'leads','edit') AND updated_by = auth.uid());
CREATE POLICY "measurement editors delete imagery workspaces" ON public.roof_imagery_workspaces FOR DELETE TO authenticated USING (public.has_perm(company_id,'leads','edit'));

CREATE OR REPLACE FUNCTION public.validate_roof_imagery_reference_company()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE source_company uuid;
BEGIN
  SELECT company_id INTO source_company FROM public.roof_measurements WHERE id = NEW.source_measurement_id;
  IF source_company IS NULL OR source_company <> NEW.company_id THEN
    RAISE EXCEPTION 'Imagery reference and measurement must belong to the same company';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_roof_imagery_reference_company
BEFORE INSERT OR UPDATE ON public.roof_imagery_references
FOR EACH ROW EXECUTE FUNCTION public.validate_roof_imagery_reference_company();

CREATE OR REPLACE FUNCTION public.validate_roof_imagery_workspace_company()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE source_company uuid;
DECLARE reference_company uuid;
DECLARE reference_source uuid;
BEGIN
  SELECT company_id INTO source_company FROM public.roof_measurements WHERE id = NEW.source_measurement_id;
  IF source_company IS NULL OR source_company <> NEW.company_id THEN
    RAISE EXCEPTION 'Imagery workspace and measurement must belong to the same company';
  END IF;
  IF NEW.selected_provider = 'upload' THEN
    SELECT company_id, source_measurement_id INTO reference_company, reference_source FROM public.roof_imagery_references WHERE id = NEW.selected_reference_id;
    IF reference_company IS NULL OR reference_company <> NEW.company_id OR reference_source <> NEW.source_measurement_id THEN
      RAISE EXCEPTION 'Uploaded imagery must belong to the same company and source measurement';
    END IF;
  ELSIF NEW.selected_reference_id IS NOT NULL OR NEW.calibration IS NOT NULL THEN
    RAISE EXCEPTION 'Google imagery selection cannot reference an upload or upload calibration';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_roof_imagery_workspace_company
BEFORE INSERT OR UPDATE ON public.roof_imagery_workspaces
FOR EACH ROW EXECUTE FUNCTION public.validate_roof_imagery_workspace_company();