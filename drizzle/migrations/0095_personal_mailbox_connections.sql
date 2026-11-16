CREATE TABLE public.app_user_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  connector_id text NOT NULL,
  connection_key_ciphertext text NOT NULL,
  mailbox_email text,
  reconnect_required boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, connector_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_user_connections TO service_role;
ALTER TABLE public.app_user_connections ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.mail_settings (
  user_id uuid NOT NULL,
  connector_id text NOT NULL CHECK (connector_id IN ('google_mail','microsoft_outlook')),
  signature text NOT NULL DEFAULT '' CHECK (length(signature) <= 4000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, connector_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mail_settings TO authenticated;
GRANT ALL ON public.mail_settings TO service_role;
ALTER TABLE public.mail_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own mail settings" ON public.mail_settings FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.mail_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  user_id uuid NOT NULL,
  connector_id text NOT NULL CHECK (connector_id IN ('google_mail','microsoft_outlook')),
  provider_message_id text NOT NULL,
  provider_thread_id text,
  direction text NOT NULL CHECK (direction IN ('in','out')),
  from_addr text,
  to_addrs text,
  subject text,
  snippet text,
  sent_at timestamptz,
  lead_id text,
  shared boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, connector_id, provider_message_id),
  CHECK (NOT shared OR lead_id IS NOT NULL)
);
CREATE INDEX mail_messages_lead_idx ON public.mail_messages (company_id, lead_id) WHERE shared;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mail_messages TO authenticated;
GRANT ALL ON public.mail_messages TO service_role;
ALTER TABLE public.mail_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mail read own or shared" ON public.mail_messages FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (shared AND public.is_member(company_id) AND public.can_record(company_id, 'leads', false)));
CREATE POLICY "mail insert own" ON public.mail_messages FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_member(company_id));
CREATE POLICY "mail update own" ON public.mail_messages FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND public.is_member(company_id));
CREATE POLICY "mail delete own" ON public.mail_messages FOR DELETE TO authenticated
  USING (user_id = auth.uid());