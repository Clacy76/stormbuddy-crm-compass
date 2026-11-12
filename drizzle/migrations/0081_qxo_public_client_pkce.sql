ALTER TABLE public.supplier_oauth_states
  ADD COLUMN code_verifier_enc bytea,
  ADD COLUMN redirect_uri text;

COMMENT ON COLUMN public.supplier_oauth_states.code_verifier_enc IS 'Server-encrypted QXO PKCE verifier bound to this single-use company/user/environment state.';
COMMENT ON COLUMN public.supplier_oauth_states.redirect_uri IS 'Exact QXO redirect URI used for both authorization and code exchange; null for legacy ABC/SRS states.';

ALTER TABLE public.supplier_oauth_states
  ADD CONSTRAINT supplier_oauth_pkce_qxo_only CHECK ((supplier = 'QXO') OR (code_verifier_enc IS NULL AND redirect_uri IS NULL));