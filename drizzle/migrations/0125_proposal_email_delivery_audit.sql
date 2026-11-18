CREATE TABLE public.company_proposal_settings (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  reply_to text,
  reply_to_verified_at timestamptz,
  reply_to_verified_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.company_proposal_settings TO authenticated;
GRANT ALL ON public.company_proposal_settings TO service_role;
ALTER TABLE public.company_proposal_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read proposal email settings" ON public.company_proposal_settings FOR SELECT TO authenticated
  USING (public.is_member(company_id));

CREATE OR REPLACE FUNCTION public.set_company_proposal_reply_to(_company uuid, _email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE normalized text := lower(btrim(_email));
DECLARE account_email text;
DECLARE confirmed timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in'; END IF;
  IF NOT public.has_company_role(_company, ARRAY['owner']) THEN RAISE EXCEPTION 'Only a company owner can change proposal reply settings'; END IF;
  IF normalized !~ '^[^[:space:]@<>,;"]+@[^[:space:]@<>,;"]+\.[^[:space:]@<>,;"]+$' THEN RAISE EXCEPTION 'Enter a valid email address'; END IF;
  SELECT lower(email), email_confirmed_at INTO account_email, confirmed FROM auth.users WHERE id = auth.uid();
  IF confirmed IS NULL OR account_email IS DISTINCT FROM normalized THEN
    RAISE EXCEPTION 'Reply-To must exactly match your confirmed sign-in email. Other business addresses need a verified mailbox connection.';
  END IF;
  INSERT INTO public.company_proposal_settings(company_id, reply_to, reply_to_verified_at, reply_to_verified_by, updated_at)
  VALUES (_company, normalized, now(), auth.uid(), now())
  ON CONFLICT (company_id) DO UPDATE SET reply_to = EXCLUDED.reply_to,
    reply_to_verified_at = EXCLUDED.reply_to_verified_at,
    reply_to_verified_by = EXCLUDED.reply_to_verified_by,
    updated_at = now();
  INSERT INTO public.access_audit(company_id, actor, action, detail)
  VALUES (_company, auth.uid(), 'proposal_reply_to_verified', normalized);
  RETURN jsonb_build_object('ok', true, 'replyTo', normalized, 'verifiedAt', now());
END;
$$;
REVOKE ALL ON FUNCTION public.set_company_proposal_reply_to(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_company_proposal_reply_to(uuid, text) TO authenticated;

CREATE TABLE public.proposal_email_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  proposal_id bigint NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
  lead_rec_id text NOT NULL,
  user_id uuid NOT NULL,
  idempotency_key text NOT NULL,
  delivery_mode text NOT NULL CHECK (delivery_mode IN ('connected_mailbox', 'stormbuddy')),
  connector_id text CHECK (connector_id IN ('google_mail', 'microsoft_outlook', 'stormbuddy')),
  actual_sender text NOT NULL,
  reply_to text,
  recipient text NOT NULL,
  subject text NOT NULL,
  outcome text NOT NULL DEFAULT 'sending' CHECK (outcome IN ('sending', 'accepted', 'rejected', 'suppressed', 'unconfirmed')),
  provider_message_id text,
  provider_outcome text NOT NULL DEFAULT 'not_attempted',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX proposal_email_deliveries_activity_idx ON public.proposal_email_deliveries (company_id, lead_rec_id, created_at DESC);
GRANT SELECT ON public.proposal_email_deliveries TO authenticated;
GRANT ALL ON public.proposal_email_deliveries TO service_role;
ALTER TABLE public.proposal_email_deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read proposal delivery activity" ON public.proposal_email_deliveries FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (public.is_member(company_id) AND public.can_record(company_id, 'leads', false)));

ALTER TABLE public.mail_messages DROP CONSTRAINT mail_messages_connector_id_check;
ALTER TABLE public.mail_messages ADD CONSTRAINT mail_messages_connector_id_check
  CHECK (connector_id IN ('google_mail', 'microsoft_outlook', 'stormbuddy'));