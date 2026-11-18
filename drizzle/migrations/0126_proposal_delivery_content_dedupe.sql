ALTER TABLE public.proposal_email_deliveries ADD COLUMN content_hash text;
CREATE UNIQUE INDEX proposal_email_deliveries_content_dedupe
ON public.proposal_email_deliveries (user_id, proposal_id, delivery_mode, content_hash)
WHERE outcome IN ('sending', 'unconfirmed', 'accepted') AND content_hash IS NOT NULL;
COMMENT ON COLUMN public.proposal_email_deliveries.content_hash IS 'SHA-256 of validated recipient, subject, proposal text and attachments; used to prevent duplicate provider submissions.';
COMMENT ON INDEX public.proposal_email_deliveries_content_dedupe IS 'Prevents duplicate sends after retries, double submissions, and ambiguous provider timeouts; rejected attempts remain retryable.';