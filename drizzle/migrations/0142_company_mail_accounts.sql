CREATE TABLE public.company_mail_accounts (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('smtp', 'google_mail', 'microsoft_outlook')),
  from_email text NOT NULL,
  smtp_host text,
  smtp_port integer,
  smtp_security text CHECK (smtp_security IN ('tls', 'starttls')),
  smtp_username text,
  smtp_password_ciphertext text,
  mailbox_user_id uuid,
  verified_at timestamptz,
  last_error text,
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT company_mail_accounts_shape CHECK (
    (provider = 'smtp' AND smtp_host IS NOT NULL AND smtp_port IS NOT NULL AND smtp_security IS NOT NULL AND smtp_username IS NOT NULL AND smtp_password_ciphertext IS NOT NULL AND mailbox_user_id IS NULL)
    OR (provider <> 'smtp' AND mailbox_user_id IS NOT NULL AND smtp_password_ciphertext IS NULL)
  )
);
CREATE INDEX company_mail_accounts_mailbox_user_idx ON public.company_mail_accounts (mailbox_user_id);
COMMENT ON TABLE public.company_mail_accounts IS 'Company-level outgoing email sender. Server-only: no browser policies on purpose; read and written by server functions after membership/role checks.';
GRANT ALL ON public.company_mail_accounts TO service_role;
ALTER TABLE public.company_mail_accounts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.proposal_email_deliveries DROP CONSTRAINT proposal_email_deliveries_delivery_mode_check;
ALTER TABLE public.proposal_email_deliveries ADD CONSTRAINT proposal_email_deliveries_delivery_mode_check CHECK (delivery_mode = ANY (ARRAY['connected_mailbox'::text, 'stormbuddy'::text, 'company_mailbox'::text]));
ALTER TABLE public.proposal_email_deliveries DROP CONSTRAINT proposal_email_deliveries_connector_id_check;
ALTER TABLE public.proposal_email_deliveries ADD CONSTRAINT proposal_email_deliveries_connector_id_check CHECK (connector_id = ANY (ARRAY['google_mail'::text, 'microsoft_outlook'::text, 'stormbuddy'::text, 'smtp'::text]));