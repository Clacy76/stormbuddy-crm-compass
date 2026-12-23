ALTER TABLE public.company_mail_accounts ADD COLUMN connection_key_ciphertext text;
ALTER TABLE public.company_mail_accounts ADD COLUMN reconnect_required boolean NOT NULL DEFAULT false;
ALTER TABLE public.company_mail_accounts DROP CONSTRAINT company_mail_accounts_shape;
ALTER TABLE public.company_mail_accounts ADD CONSTRAINT company_mail_accounts_shape CHECK (
  (provider = 'smtp' AND smtp_host IS NOT NULL AND smtp_port IS NOT NULL AND smtp_security IS NOT NULL AND smtp_username IS NOT NULL AND smtp_password_ciphertext IS NOT NULL AND connection_key_ciphertext IS NULL AND mailbox_user_id IS NULL)
  OR (provider <> 'smtp' AND connection_key_ciphertext IS NOT NULL AND smtp_password_ciphertext IS NULL AND mailbox_user_id IS NULL)
);
COMMENT ON COLUMN public.company_mail_accounts.mailbox_user_id IS 'DEPRECATED: replaced by connection_key_ciphertext. A company sender never reuses a person''s mailbox connection.';
COMMENT ON COLUMN public.company_mail_accounts.connection_key_ciphertext IS 'Encrypted connection handle for the company-owned Gmail or Microsoft mailbox, authorized separately by an owner or admin. Server-only.';