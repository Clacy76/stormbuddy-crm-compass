ALTER TABLE public.app_user_connections ADD COLUMN gmail_send_only_at timestamptz;
COMMENT ON COLUMN public.app_user_connections.gmail_send_only_at IS 'App requested send-only consent and verified Google identity at this time; not proof that older Google grants were revoked.';
CREATE TABLE public.gmail_send_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id), user_id uuid NOT NULL,
 idempotency_key text NOT NULL, content_hash text NOT NULL, actual_sender text NOT NULL, outcome text NOT NULL DEFAULT 'sending' CHECK (outcome IN ('sending','accepted','rejected','unconfirmed')),
 provider_message_id text, error_message text, created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 UNIQUE (user_id,idempotency_key)
);
GRANT SELECT ON public.gmail_send_attempts TO authenticated;
GRANT ALL ON public.gmail_send_attempts TO service_role;
ALTER TABLE public.gmail_send_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sender sees own company Gmail attempts" ON public.gmail_send_attempts FOR SELECT TO authenticated USING (user_id=auth.uid() AND public.is_member(company_id));
CREATE UNIQUE INDEX gmail_send_content_once ON public.gmail_send_attempts(company_id,user_id,content_hash) WHERE outcome IN ('sending','accepted','unconfirmed');