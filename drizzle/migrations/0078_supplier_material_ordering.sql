CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.supplier_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  supplier text NOT NULL CHECK (supplier IN ('QXO','ABC Supply','SRS Distribution')),
  environment text NOT NULL DEFAULT 'uat' CHECK (environment IN ('uat','sandbox','production')),
  status text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('disconnected','pending','connected','error')),
  account_id text,
  account_name text,
  branch_id text,
  branch_name text,
  submit_enabled boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  last_verified_at timestamptz,
  last_error text,
  connected_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, supplier),
  CHECK ((supplier = 'QXO' AND environment IN ('uat','production')) OR (supplier <> 'QXO' AND environment IN ('sandbox','production'))),
  CHECK (NOT submit_enabled OR (verified_at IS NOT NULL AND account_id IS NOT NULL AND branch_id IS NOT NULL))
);
GRANT SELECT ON public.supplier_connections TO authenticated;
GRANT ALL ON public.supplier_connections TO service_role;
ALTER TABLE public.supplier_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "supplier connection view" ON public.supplier_connections FOR SELECT TO authenticated
  USING (public.has_perm(company_id,'purchasing','view') OR public.has_perm(company_id,'integrations','manage'));

CREATE TABLE public.supplier_credentials (
  connection_id uuid PRIMARY KEY REFERENCES public.supplier_connections(id) ON DELETE CASCADE,
  access_token_enc bytea,
  refresh_token_enc bytea,
  access_expires_at timestamptz,
  refresh_expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.supplier_credentials TO service_role;
ALTER TABLE public.supplier_credentials ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.supplier_oauth_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  supplier text NOT NULL CHECK (supplier IN ('QXO','ABC Supply','SRS Distribution')),
  environment text NOT NULL CHECK (environment IN ('uat','sandbox','production')),
  state_hash text NOT NULL UNIQUE,
  created_by uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.supplier_oauth_states TO service_role;
ALTER TABLE public.supplier_oauth_states ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.supplier_order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.material_orders(id) ON DELETE CASCADE,
  actor uuid,
  event text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.supplier_order_events TO authenticated;
GRANT ALL ON public.supplier_order_events TO service_role;
ALTER TABLE public.supplier_order_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "supplier order event view" ON public.supplier_order_events FOR SELECT TO authenticated
  USING (public.has_perm(company_id,'purchasing','view') OR public.has_perm(company_id,'jobs','view'));

ALTER TABLE public.material_orders
  ADD COLUMN supplier_environment text,
  ADD COLUMN supplier_account_id text,
  ADD COLUMN supplier_branch_id text,
  ADD COLUMN supplier_request_id text UNIQUE,
  ADD COLUMN supplier_state text,
  ADD COLUMN supplier_order_id text,
  ADD COLUMN supplier_receipt jsonb,
  ADD COLUMN supplier_message text,
  ADD COLUMN supplier_submitted_at timestamptz,
  ADD COLUMN supplier_status_checked_at timestamptz;

INSERT INTO public.supplier_connections (company_id,supplier,environment,status,account_id,account_name,branch_id,branch_name,submit_enabled,verified_at,last_verified_at,connected_by,updated_at)
SELECT company_id,'QXO',environment,CASE WHEN verified_at IS NULL THEN 'disconnected' ELSE 'connected' END,account_id,account_name,branch_id,branch_name,submit_enabled,verified_at,verified_at,updated_by,updated_at
FROM public.qxo_connections
ON CONFLICT (company_id,supplier) DO NOTHING;

CREATE OR REPLACE FUNCTION public.supplier_encrypt_token(_token text, _key text)
RETURNS bytea LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS
$$ SELECT pgp_sym_encrypt(_token, _key) $$;
CREATE OR REPLACE FUNCTION public.supplier_decrypt_token(_enc bytea, _key text)
RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS
$$ SELECT pgp_sym_decrypt(_enc, _key) $$;
REVOKE ALL ON FUNCTION public.supplier_encrypt_token(text,text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.supplier_decrypt_token(bytea,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.supplier_encrypt_token(text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.supplier_decrypt_token(bytea,text) TO service_role;

CREATE OR REPLACE FUNCTION public.supplier_order_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.supplier_request_id := NULL; NEW.supplier_order_id := NULL; NEW.supplier_receipt := NULL;
    NEW.supplier_message := NULL; NEW.supplier_submitted_at := NULL; NEW.supplier_status_checked_at := NULL;
    NEW.supplier_environment := NULL; NEW.supplier_account_id := NULL; NEW.supplier_branch_id := NULL;
    NEW.supplier_state := CASE WHEN NEW.supplier <> 'QXO' THEN 'draft' ELSE NULL END;
  ELSIF NEW.supplier_request_id IS DISTINCT FROM OLD.supplier_request_id
     OR NEW.supplier_state IS DISTINCT FROM OLD.supplier_state
     OR NEW.supplier_order_id IS DISTINCT FROM OLD.supplier_order_id
     OR NEW.supplier_receipt IS DISTINCT FROM OLD.supplier_receipt
     OR NEW.supplier_message IS DISTINCT FROM OLD.supplier_message
     OR NEW.supplier_submitted_at IS DISTINCT FROM OLD.supplier_submitted_at
     OR NEW.supplier_status_checked_at IS DISTINCT FROM OLD.supplier_status_checked_at
     OR NEW.supplier_environment IS DISTINCT FROM OLD.supplier_environment
     OR NEW.supplier_account_id IS DISTINCT FROM OLD.supplier_account_id
     OR NEW.supplier_branch_id IS DISTINCT FROM OLD.supplier_branch_id THEN
    RAISE EXCEPTION 'Supplier order status is set by the server only';
  END IF;
  IF COALESCE(OLD.supplier_state, OLD.qxo_state, 'draft') IN ('submitting','confirmed','unknown')
     AND (NEW.items IS DISTINCT FROM OLD.items OR NEW.supplier IS DISTINCT FROM OLD.supplier OR NEW.job_rec_id IS DISTINCT FROM OLD.job_rec_id) THEN
    RAISE EXCEPTION 'A submitted or ambiguous supplier order cannot be edited';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER supplier_order_guard BEFORE INSERT OR UPDATE ON public.material_orders FOR EACH ROW EXECUTE FUNCTION public.supplier_order_guard();

CREATE OR REPLACE FUNCTION public.material_order_job_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crm_records r WHERE r.company_id = NEW.company_id AND r.kind = 'jobs' AND r.rec_id = NEW.job_rec_id) THEN
    RAISE EXCEPTION 'Material orders must belong to a job in the same company';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER material_order_job_guard BEFORE INSERT OR UPDATE OF company_id, job_rec_id ON public.material_orders FOR EACH ROW EXECUTE FUNCTION public.material_order_job_guard();

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['supplier_connections','supplier_oauth_states'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.deny_sandbox_company()', t || '_sandbox_deny', t);
  END LOOP;
END $$;