ALTER TABLE public.supplier_oauth_states
  DROP CONSTRAINT supplier_oauth_pkce_qxo_only;

ALTER TABLE public.supplier_oauth_states
  ADD CONSTRAINT supplier_oauth_redirect_binding CHECK (
    supplier = 'QXO'
    OR (
      code_verifier_enc IS NULL
      AND (
        (supplier = 'ABC Supply' AND redirect_uri = 'https://newlook.stormbuddy.co/api/public/suppliers/callback')
        OR (supplier <> 'ABC Supply' AND redirect_uri IS NULL)
      )
    )
  );

COMMENT ON COLUMN public.supplier_oauth_states.code_verifier_enc IS 'Server-encrypted QXO PKCE verifier bound to this single-use company/user/environment state; null for ABC and SRS.';

COMMENT ON COLUMN public.supplier_oauth_states.redirect_uri IS 'Exact supplier redirect URI used for authorization and code exchange; required canonical callback for ABC, null for legacy SRS states.';