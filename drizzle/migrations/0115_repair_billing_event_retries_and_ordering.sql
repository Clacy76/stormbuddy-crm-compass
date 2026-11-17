ALTER TABLE public.billing_events
  ADD COLUMN processing_status text NOT NULL DEFAULT 'complete',
  ADD COLUMN attempts integer NOT NULL DEFAULT 1,
  ADD COLUMN occurred_at timestamptz,
  ADD COLUMN last_error text,
  ADD COLUMN company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;

ALTER TABLE public.billing_events
  ADD CONSTRAINT billing_events_processing_status_check
  CHECK (processing_status IN ('processing', 'complete', 'failed')),
  ADD CONSTRAINT billing_events_attempts_check CHECK (attempts > 0);

ALTER TABLE public.billing_entitlements
  ADD COLUMN source_event_id text,
  ADD COLUMN source_occurred_at timestamptz;

CREATE OR REPLACE FUNCTION public.claim_billing_event(
  p_event_id text,
  p_environment text,
  p_kind text,
  p_payload jsonb,
  p_occurred_at timestamptz
)
RETURNS TABLE(outcome text, company_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing public.billing_events%ROWTYPE;
BEGIN
  INSERT INTO public.billing_events (
    event_id, environment, kind, payload, occurred_at,
    processing_status, attempts, processed_at
  ) VALUES (
    p_event_id, p_environment, p_kind, p_payload, p_occurred_at,
    'processing', 1, now()
  ) ON CONFLICT (event_id) DO NOTHING;

  IF FOUND THEN
    RETURN QUERY SELECT 'claimed'::text, NULL::uuid;
    RETURN;
  END IF;

  SELECT * INTO existing
  FROM public.billing_events
  WHERE event_id = p_event_id
  FOR UPDATE;

  IF existing.processing_status = 'complete' THEN
    RETURN QUERY SELECT 'duplicate'::text, existing.company_id;
    RETURN;
  END IF;

  IF existing.processing_status = 'processing'
     AND existing.processed_at > now() - interval '2 minutes' THEN
    RETURN QUERY SELECT 'in_progress'::text, existing.company_id;
    RETURN;
  END IF;

  UPDATE public.billing_events
  SET environment = p_environment,
      kind = p_kind,
      payload = p_payload,
      occurred_at = p_occurred_at,
      processing_status = 'processing',
      attempts = attempts + 1,
      processed_at = now(),
      last_error = NULL
  WHERE event_id = p_event_id;

  RETURN QUERY SELECT 'claimed'::text, existing.company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_billing_event(
  p_event_id text,
  p_company_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.billing_events
  SET processing_status = 'complete',
      company_id = COALESCE(p_company_id, company_id),
      processed_at = now(),
      last_error = NULL
  WHERE event_id = p_event_id;
$$;

CREATE OR REPLACE FUNCTION public.fail_billing_event(
  p_event_id text,
  p_error text
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.billing_events
  SET processing_status = 'failed',
      processed_at = now(),
      last_error = left(p_error, 1000)
  WHERE event_id = p_event_id;
$$;

REVOKE ALL ON FUNCTION public.claim_billing_event(text, text, text, jsonb, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_billing_event(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_billing_event(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_billing_event(text, text, text, jsonb, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_billing_event(text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_billing_event(text, text) TO service_role;