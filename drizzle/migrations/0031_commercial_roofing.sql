CREATE TABLE public.commercial_properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  lead_rec_id text,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  address text NOT NULL DEFAULT '',
  owner_contact text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.commercial_buildings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  property_id uuid NOT NULL REFERENCES public.commercial_properties(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  notes text NOT NULL DEFAULT '',
  sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.commercial_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  property_id uuid NOT NULL REFERENCES public.commercial_properties(id) ON DELETE CASCADE,
  building_id uuid NOT NULL REFERENCES public.commercial_buildings(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  roof_system text NOT NULL DEFAULT 'TPO' CHECK (roof_system IN ('TPO','PVC','EPDM','BUR','Modified bitumen','Metal','Coating')),
  area_sqft numeric NOT NULL DEFAULT 0 CHECK (area_sqft >= 0 AND area_sqft <= 5000000),
  slope text NOT NULL DEFAULT '1/4:12',
  deck text NOT NULL DEFAULT '',
  insulation text NOT NULL DEFAULT '',
  cover_board text NOT NULL DEFAULT '',
  perimeter_lf numeric NOT NULL DEFAULT 0 CHECK (perimeter_lf >= 0),
  penetrations integer NOT NULL DEFAULT 0 CHECK (penetrations >= 0),
  drains integer NOT NULL DEFAULT 0 CHECK (drains >= 0),
  condition text NOT NULL DEFAULT '',
  warranty jsonb NOT NULL DEFAULT '{}'::jsonb,
  photos text[] NOT NULL DEFAULT '{}',
  takeoff jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.commercial_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  property_id uuid NOT NULL REFERENCES public.commercial_properties(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Commercial roofing proposal',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','declined')),
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  scope_notes text NOT NULL DEFAULT '',
  exclusions text NOT NULL DEFAULT '',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.commercial_properties, public.commercial_buildings, public.commercial_sections, public.commercial_proposals TO authenticated;
GRANT ALL ON public.commercial_properties, public.commercial_buildings, public.commercial_sections, public.commercial_proposals TO service_role;
ALTER TABLE public.commercial_properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_proposals ENABLE ROW LEVEL SECURITY;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['commercial_properties','commercial_buildings','commercial_sections','commercial_proposals'] LOOP
    EXECUTE format('CREATE POLICY "jobs viewers read" ON public.%I FOR SELECT TO authenticated USING (public.has_perm(company_id, ''jobs'', ''view''))', t);
    EXECUTE format('CREATE POLICY "jobs editors add" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, ''jobs'', ''edit''))', t);
    EXECUTE format('CREATE POLICY "jobs editors update" ON public.%I FOR UPDATE TO authenticated USING (public.has_perm(company_id, ''jobs'', ''edit'')) WITH CHECK (public.has_perm(company_id, ''jobs'', ''edit''))', t);
    EXECUTE format('CREATE POLICY "managers delete" ON public.%I FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY[''owner'',''office'']))', t);
  END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.commercial_child_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'commercial_buildings' OR TG_TABLE_NAME = 'commercial_proposals' THEN
    IF NOT EXISTS (SELECT 1 FROM commercial_properties p WHERE p.id = NEW.property_id AND p.company_id = NEW.company_id) THEN
      RAISE EXCEPTION 'Property belongs to another company';
    END IF;
  ELSIF TG_TABLE_NAME = 'commercial_sections' THEN
    IF NOT EXISTS (SELECT 1 FROM commercial_buildings b WHERE b.id = NEW.building_id AND b.property_id = NEW.property_id AND b.company_id = NEW.company_id) THEN
      RAISE EXCEPTION 'Building belongs to another property or company';
    END IF;
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER commercial_buildings_guard BEFORE INSERT OR UPDATE ON public.commercial_buildings FOR EACH ROW EXECUTE FUNCTION public.commercial_child_guard();
CREATE TRIGGER commercial_sections_guard BEFORE INSERT OR UPDATE ON public.commercial_sections FOR EACH ROW EXECUTE FUNCTION public.commercial_child_guard();
CREATE TRIGGER commercial_proposals_guard BEFORE INSERT OR UPDATE ON public.commercial_proposals FOR EACH ROW EXECUTE FUNCTION public.commercial_child_guard();
CREATE INDEX ON public.commercial_properties(company_id);
CREATE INDEX ON public.commercial_buildings(property_id);
CREATE INDEX ON public.commercial_sections(property_id);
CREATE INDEX ON public.commercial_proposals(property_id);