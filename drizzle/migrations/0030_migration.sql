CREATE TABLE public.qxo_connections (
  company_id uuid PRIMARY KEY,
  environment text NOT NULL DEFAULT 'uat',
  account_id text,
  account_name text,
  branch_id text,
  branch_name text,
  job_number text,
  submit_enabled boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.qxo_connections TO authenticated;
GRANT ALL ON public.qxo_connections TO service_role;
ALTER TABLE public.qxo_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qxo view" ON public.qxo_connections FOR SELECT TO authenticated
  USING (has_perm(company_id,'purchasing','view') OR has_perm(company_id,'integrations','manage'));
CREATE POLICY "qxo add" ON public.qxo_connections FOR INSERT TO authenticated
  WITH CHECK (has_perm(company_id,'integrations','manage'));
CREATE POLICY "qxo edit" ON public.qxo_connections FOR UPDATE TO authenticated
  USING (has_perm(company_id,'integrations','manage')) WITH CHECK (has_perm(company_id,'integrations','manage'));

-- verified_at / submit_enabled may only be set by the server after a real QXO check
CREATE OR REPLACE FUNCTION public.qxo_conn_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    IF TG_OP = 'INSERT' THEN NEW.verified_at := NULL; NEW.submit_enabled := false;
    ELSIF NEW.verified_at IS DISTINCT FROM OLD.verified_at OR NEW.environment IS DISTINCT FROM OLD.environment THEN
      RAISE EXCEPTION 'QXO verification is set by the server only';
    END IF;
    IF NEW.submit_enabled AND NEW.verified_at IS NULL THEN RAISE EXCEPTION 'Verify the QXO connection first'; END IF;
    IF TG_OP = 'UPDATE' AND (NEW.account_id IS DISTINCT FROM OLD.account_id) THEN NEW.verified_at := NULL; NEW.submit_enabled := false; END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER qxo_conn_guard BEFORE INSERT OR UPDATE ON public.qxo_connections FOR EACH ROW EXECUTE FUNCTION public.qxo_conn_guard();

ALTER TABLE public.material_orders
  ADD COLUMN qxo_uuid text UNIQUE,
  ADD COLUMN qxo_state text,
  ADD COLUMN qxo_order_id text,
  ADD COLUMN qxo_account_id text,
  ADD COLUMN qxo_environment text,
  ADD COLUMN qxo_submitted_at timestamptz,
  ADD COLUMN qxo_message text;

CREATE OR REPLACE FUNCTION public.qxo_order_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.qxo_order_id := NULL; NEW.qxo_submitted_at := NULL; NEW.qxo_message := NULL; NEW.qxo_uuid := NULL;
    NEW.qxo_state := CASE WHEN NEW.supplier = 'QXO' THEN 'draft' ELSE NULL END;
  ELSIF NEW.qxo_uuid IS DISTINCT FROM OLD.qxo_uuid OR NEW.qxo_state IS DISTINCT FROM OLD.qxo_state
     OR NEW.qxo_order_id IS DISTINCT FROM OLD.qxo_order_id OR NEW.qxo_submitted_at IS DISTINCT FROM OLD.qxo_submitted_at
     OR NEW.qxo_account_id IS DISTINCT FROM OLD.qxo_account_id OR NEW.qxo_environment IS DISTINCT FROM OLD.qxo_environment
     OR NEW.qxo_message IS DISTINCT FROM OLD.qxo_message THEN
    RAISE EXCEPTION 'QXO order status is set by the server only';
  ELSIF OLD.qxo_state IN ('submitting','confirmed','unknown') AND (NEW.items IS DISTINCT FROM OLD.items OR NEW.supplier IS DISTINCT FROM OLD.supplier) THEN
    RAISE EXCEPTION 'This order was sent to QXO and can no longer be edited';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER qxo_order_guard BEFORE INSERT OR UPDATE ON public.material_orders FOR EACH ROW EXECUTE FUNCTION public.qxo_order_guard();