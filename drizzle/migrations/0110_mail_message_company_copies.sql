ALTER TABLE public.mail_messages
  DROP CONSTRAINT mail_messages_user_id_connector_id_provider_message_id_key;

ALTER TABLE public.mail_messages
  ADD CONSTRAINT mail_messages_company_user_connector_provider_key
  UNIQUE (company_id, user_id, connector_id, provider_message_id);