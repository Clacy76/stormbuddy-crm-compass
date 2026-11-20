ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS phone text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS street_address text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address_unit text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS city text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS state text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS postal_code text NOT NULL DEFAULT '';

CREATE TABLE public.user_contact_details (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  phone text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT '',
  street_address text NOT NULL DEFAULT '',
  address_unit text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT '',
  postal_code text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_contact_details TO authenticated;
GRANT ALL ON public.user_contact_details TO service_role;

ALTER TABLE public.user_contact_details ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users read own contact details"
ON public.user_contact_details FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "users add own contact details"
ON public.user_contact_details FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "users update own contact details"
ON public.user_contact_details FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "users delete own contact details"
ON public.user_contact_details FOR DELETE TO authenticated
USING (user_id = auth.uid());

INSERT INTO public.user_contact_details (user_id, contact_email)
SELECT id, email FROM public.profiles
ON CONFLICT (user_id) DO NOTHING;

DROP POLICY IF EXISTS "accounting managers add company branding" ON public.company_branding;
DROP POLICY IF EXISTS "accounting managers edit company branding" ON public.company_branding;
DROP POLICY IF EXISTS "accounting managers delete company branding" ON public.company_branding;

CREATE POLICY "owners add company branding"
ON public.company_branding FOR INSERT TO authenticated
WITH CHECK (public.has_company_role(company_id, ARRAY['owner'::text]));

CREATE POLICY "owners edit company branding"
ON public.company_branding FOR UPDATE TO authenticated
USING (public.has_company_role(company_id, ARRAY['owner'::text]))
WITH CHECK (public.has_company_role(company_id, ARRAY['owner'::text]));

CREATE POLICY "owners delete company branding"
ON public.company_branding FOR DELETE TO authenticated
USING (public.has_company_role(company_id, ARRAY['owner'::text]));

DROP POLICY IF EXISTS "accounting managers upload invoice branding" ON storage.objects;
DROP POLICY IF EXISTS "accounting managers update invoice branding" ON storage.objects;
DROP POLICY IF EXISTS "accounting managers delete invoice branding" ON storage.objects;

CREATE POLICY "owners upload invoice branding"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'company-branding'
  AND lower(storage.extension(name)) IN ('png', 'jpg', 'jpeg', 'webp')
  AND public.has_company_role(((storage.foldername(name))[1])::uuid, ARRAY['owner'::text])
);

CREATE POLICY "owners update invoice branding"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'company-branding'
  AND public.has_company_role(((storage.foldername(name))[1])::uuid, ARRAY['owner'::text])
)
WITH CHECK (
  bucket_id = 'company-branding'
  AND lower(storage.extension(name)) IN ('png', 'jpg', 'jpeg', 'webp')
  AND public.has_company_role(((storage.foldername(name))[1])::uuid, ARRAY['owner'::text])
);

CREATE POLICY "owners delete invoice branding"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'company-branding'
  AND public.has_company_role(((storage.foldername(name))[1])::uuid, ARRAY['owner'::text])
);