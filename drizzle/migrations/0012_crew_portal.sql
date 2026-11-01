CREATE TABLE public.material_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  job_rec_id text NOT NULL,
  po text NOT NULL DEFAULT '',
  supplier text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','delivered')),
  delivery_date date,
  delivery_time text NOT NULL DEFAULT '',
  method text NOT NULL DEFAULT 'Delivery',
  address text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  crew_received_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.material_orders TO authenticated;
GRANT ALL ON public.material_orders TO service_role;
ALTER TABLE public.material_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view orders" ON public.material_orders FOR SELECT TO authenticated USING (public.has_perm(company_id,'jobs','view') OR public.has_perm(company_id,'purchasing','view'));
CREATE POLICY "add orders" ON public.material_orders FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'jobs','edit') OR public.has_perm(company_id,'purchasing','edit'));
CREATE POLICY "edit orders" ON public.material_orders FOR UPDATE TO authenticated USING (public.has_perm(company_id,'jobs','edit') OR public.has_perm(company_id,'purchasing','edit')) WITH CHECK (public.has_perm(company_id,'jobs','edit') OR public.has_perm(company_id,'purchasing','edit'));
CREATE POLICY "delete orders" ON public.material_orders FOR DELETE TO authenticated USING (public.has_perm(company_id,'purchasing','delete') OR public.has_company_role(company_id, ARRAY['owner']));

CREATE TABLE public.crews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  leader text NOT NULL DEFAULT '',
  email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  trade text NOT NULL DEFAULT '',
  service_area text NOT NULL DEFAULT '',
  crew_size integer NOT NULL DEFAULT 1,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, email)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crews TO authenticated;
GRANT ALL ON public.crews TO service_role;
ALTER TABLE public.crews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view crews" ON public.crews FOR SELECT TO authenticated USING (public.has_perm(company_id,'jobs','view'));
CREATE POLICY "add crews" ON public.crews FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'jobs','edit'));
CREATE POLICY "edit crews" ON public.crews FOR UPDATE TO authenticated USING (public.has_perm(company_id,'jobs','edit')) WITH CHECK (public.has_perm(company_id,'jobs','edit'));
CREATE POLICY "delete crews" ON public.crews FOR DELETE TO authenticated USING (public.has_perm(company_id,'jobs','edit'));

CREATE TABLE public.crew_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  crew_id uuid NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  job_rec_id text NOT NULL,
  job_label text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  start_date date,
  end_date date,
  scope text NOT NULL DEFAULT '',
  instructions text NOT NULL DEFAULT '',
  contact text NOT NULL DEFAULT '',
  share jsonb NOT NULL DEFAULT '{"materials":true,"supplier":false,"contact":true,"instructions":true}'::jsonb,
  progress integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'assigned',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crew_id, job_rec_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crew_assignments TO authenticated;
GRANT ALL ON public.crew_assignments TO service_role;
ALTER TABLE public.crew_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view assignments" ON public.crew_assignments FOR SELECT TO authenticated USING (public.has_perm(company_id,'jobs','view'));
CREATE POLICY "add assignments" ON public.crew_assignments FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'jobs','edit'));
CREATE POLICY "edit assignments" ON public.crew_assignments FOR UPDATE TO authenticated USING (public.has_perm(company_id,'jobs','edit')) WITH CHECK (public.has_perm(company_id,'jobs','edit'));
CREATE POLICY "delete assignments" ON public.crew_assignments FOR DELETE TO authenticated USING (public.has_perm(company_id,'jobs','edit'));

CREATE TABLE public.crew_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  crew_id uuid NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  email text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  accepted_at timestamptz,
  last_used_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.crew_access TO authenticated;
GRANT ALL ON public.crew_access TO service_role;
ALTER TABLE public.crew_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view crew access" ON public.crew_access FOR SELECT TO authenticated USING (public.has_perm(company_id,'jobs','edit'));
CREATE POLICY "revoke crew access" ON public.crew_access FOR UPDATE TO authenticated USING (public.has_perm(company_id,'jobs','edit')) WITH CHECK (public.has_perm(company_id,'jobs','edit'));

CREATE TABLE public.crew_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL REFERENCES public.crew_assignments(id) ON DELETE CASCADE,
  sender text NOT NULL CHECK (sender IN ('crew','contractor')),
  author text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'message' CHECK (kind IN ('message','progress','received','issue','request')),
  body text NOT NULL DEFAULT '',
  photo_path text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.crew_messages TO authenticated;
GRANT ALL ON public.crew_messages TO service_role;
ALTER TABLE public.crew_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view crew messages" ON public.crew_messages FOR SELECT TO authenticated USING (public.has_perm(company_id,'jobs','view'));
CREATE POLICY "contractor replies" ON public.crew_messages FOR INSERT TO authenticated WITH CHECK (sender = 'contractor' AND created_by = auth.uid() AND public.has_perm(company_id,'jobs','edit'));

CREATE TABLE public.crew_material_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL REFERENCES public.crew_assignments(id) ON DELETE CASCADE,
  item text NOT NULL,
  qty numeric NOT NULL CHECK (qty > 0),
  unit text NOT NULL DEFAULT '',
  reason text NOT NULL DEFAULT '',
  photo_path text,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','under_review','approved','rejected','ordered','delivered','closed')),
  review_note text NOT NULL DEFAULT '',
  order_id uuid REFERENCES public.material_orders(id) ON DELETE SET NULL,
  reviewed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.crew_material_requests TO authenticated;
GRANT ALL ON public.crew_material_requests TO service_role;
ALTER TABLE public.crew_material_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view material requests" ON public.crew_material_requests FOR SELECT TO authenticated USING (public.has_perm(company_id,'jobs','view'));
CREATE POLICY "approvers review requests" ON public.crew_material_requests FOR UPDATE TO authenticated USING (public.has_perm(company_id,'purchasing','approve')) WITH CHECK (public.has_perm(company_id,'purchasing','approve'));

CREATE POLICY "job viewers read crew photos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'field-photos' AND (storage.foldername(name))[2] = 'crew' AND public.has_perm(((storage.foldername(name))[1])::uuid,'jobs','view'));