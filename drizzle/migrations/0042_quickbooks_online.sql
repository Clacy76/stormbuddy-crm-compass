CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.qbo_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL UNIQUE REFERENCES public.companies(id),
  realm_id text NOT NULL,
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  access_token_enc bytea,
  refresh_token_enc bytea,
  access_expires_at timestamptz,
  refresh_expires_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'connected', 'error', 'disconnected')),
  sync_mode text NOT NULL DEFAULT 'off' CHECK (sync_mode IN ('off', 'manual', 'auto')),
  sync_enabled boolean NOT NULL DEFAULT false,
  last_success_at timestamptz,
  last_error text,
  connected_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE ON public.qbo_connections TO authenticated;
GRANT ALL ON public.qbo_connections TO service_role;

ALTER TABLE public.qbo_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY qbo_connections_select ON public.qbo_connections FOR SELECT TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'view'));
CREATE POLICY qbo_connections_update ON public.qbo_connections FOR UPDATE TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'edit'))
  WITH CHECK (public.has_perm(company_id, 'accounting', 'edit'));

CREATE TABLE public.qbo_oauth_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  state_hash text NOT NULL UNIQUE,
  created_by uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.qbo_oauth_states TO service_role;

ALTER TABLE public.qbo_oauth_states ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.qbo_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  kind text NOT NULL CHECK (kind IN ('customer', 'item', 'account', 'tax_code')),
  local_key text NOT NULL,
  qbo_id text NOT NULL,
  qbo_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, kind, local_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.qbo_mappings TO authenticated;
GRANT ALL ON public.qbo_mappings TO service_role;

ALTER TABLE public.qbo_mappings ENABLE ROW LEVEL SECURITY;

CREATE POLICY qbo_mappings_select ON public.qbo_mappings FOR SELECT TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'view'));
CREATE POLICY qbo_mappings_insert ON public.qbo_mappings FOR INSERT TO authenticated
  WITH CHECK (public.has_perm(company_id, 'accounting', 'edit'));
CREATE POLICY qbo_mappings_update ON public.qbo_mappings FOR UPDATE TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'edit'))
  WITH CHECK (public.has_perm(company_id, 'accounting', 'edit'));
CREATE POLICY qbo_mappings_delete ON public.qbo_mappings FOR DELETE TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'edit'));

CREATE TABLE public.qbo_sync_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  direction text NOT NULL CHECK (direction IN ('export', 'import')),
  entity text NOT NULL CHECK (entity IN ('invoice', 'payment', 'customer', 'item', 'account', 'tax_code')),
  local_id text NOT NULL,
  dedupe_key text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed', 'skipped')),
  attempts int NOT NULL DEFAULT 0,
  next_retry_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  qbo_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, dedupe_key)
);

GRANT SELECT ON public.qbo_sync_queue TO authenticated;
GRANT ALL ON public.qbo_sync_queue TO service_role;

ALTER TABLE public.qbo_sync_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY qbo_sync_queue_select ON public.qbo_sync_queue FOR SELECT TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'view'));

CREATE TABLE public.qbo_conflicts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  entity text NOT NULL,
  local_id text NOT NULL,
  qbo_id text,
  reason text NOT NULL,
  local_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  qbo_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolution text,
  resolved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

GRANT SELECT, UPDATE ON public.qbo_conflicts TO authenticated;
GRANT ALL ON public.qbo_conflicts TO service_role;

ALTER TABLE public.qbo_conflicts ENABLE ROW LEVEL SECURITY;

CREATE POLICY qbo_conflicts_select ON public.qbo_conflicts FOR SELECT TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'view'));
CREATE POLICY qbo_conflicts_update ON public.qbo_conflicts FOR UPDATE TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'edit'))
  WITH CHECK (public.has_perm(company_id, 'accounting', 'edit'));

CREATE TABLE public.qbo_sync_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  actor uuid,
  action text NOT NULL,
  detail text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.qbo_sync_events TO authenticated;
GRANT ALL ON public.qbo_sync_events TO service_role;

ALTER TABLE public.qbo_sync_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY qbo_sync_events_select ON public.qbo_sync_events FOR SELECT TO authenticated
  USING (public.has_perm(company_id, 'accounting', 'view'));

CREATE OR REPLACE FUNCTION public.qbo_encrypt_token(_token text, _key text)
RETURNS bytea LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS
$$ SELECT pgp_sym_encrypt(_token, _key) $$;

CREATE OR REPLACE FUNCTION public.qbo_decrypt_token(_enc bytea, _key text)
RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS
$$ SELECT pgp_sym_decrypt(_enc, _key) $$;

REVOKE ALL ON FUNCTION public.qbo_encrypt_token(text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.qbo_decrypt_token(bytea, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qbo_encrypt_token(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.qbo_decrypt_token(bytea, text) TO service_role;

CREATE OR REPLACE FUNCTION public.qbo_create_oauth_state(_company uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  t text;
BEGIN
  IF NOT public.has_perm(_company, 'accounting', 'edit') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  t := encode(extensions.gen_random_bytes(24), 'hex');
  INSERT INTO public.qbo_oauth_states (company_id, state_hash, created_by, expires_at)
  VALUES (_company, encode(extensions.digest(t, 'sha256'), 'hex'), auth.uid(), now() + interval '15 minutes');
  RETURN t;
END $$;

REVOKE ALL ON FUNCTION public.qbo_create_oauth_state(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.qbo_create_oauth_state(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.qbo_create_oauth_state(uuid) TO service_role;