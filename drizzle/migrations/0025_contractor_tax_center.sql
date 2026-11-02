CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.contractor_tax (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  contractor_key text NOT NULL,
  contractor_name text NOT NULL,
  legal_name text NOT NULL DEFAULT '',
  business_name text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  fed_classification text NOT NULL DEFAULT '',
  tin_type text NOT NULL DEFAULT '',
  tin_enc bytea,
  tin_last4 text NOT NULL DEFAULT '',
  w9_status text NOT NULL DEFAULT 'Missing' CHECK (w9_status IN ('Missing','Requested','Received','Verified')),
  electronic_consent boolean NOT NULL DEFAULT false,
  deliveries jsonb NOT NULL DEFAULT '[]'::jsonb,
  audit jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, contractor_key)
);

GRANT SELECT, INSERT, UPDATE ON public.contractor_tax TO authenticated;
GRANT ALL ON public.contractor_tax TO service_role;

ALTER TABLE public.contractor_tax ENABLE ROW LEVEL SECURITY;

CREATE POLICY contractor_tax_select ON public.contractor_tax FOR SELECT TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'view'));
CREATE POLICY contractor_tax_insert ON public.contractor_tax FOR INSERT TO authenticated
  WITH CHECK (public.has_perm(company_id, 'accounting', 'edit'));
CREATE POLICY contractor_tax_update ON public.contractor_tax FOR UPDATE TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'edit'))
  WITH CHECK (public.has_perm(company_id, 'accounting', 'edit'));

CREATE OR REPLACE FUNCTION public.tax_encrypt_tin(_tin text, _key text)
RETURNS bytea LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS
$$ SELECT pgp_sym_encrypt(_tin, _key) $$;

CREATE OR REPLACE FUNCTION public.tax_decrypt_tin(_enc bytea, _key text)
RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS
$$ SELECT pgp_sym_decrypt(_enc, _key) $$;

REVOKE ALL ON FUNCTION public.tax_encrypt_tin(text, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.tax_decrypt_tin(bytea, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.tax_encrypt_tin(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.tax_decrypt_tin(bytea, text) TO authenticated;