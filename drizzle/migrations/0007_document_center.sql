CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  title text NOT NULL,
  doc_type text NOT NULL DEFAULT 'contract',
  body text NOT NULL DEFAULT '',
  signer_name text NOT NULL DEFAULT '',
  signer_email text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  sign_token text UNIQUE,
  expires_at timestamptz,
  sent_at timestamptz,
  viewed_at timestamptz,
  signed_at timestamptz,
  signature_kind text,
  signature_data text,
  signer_ip text,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.document_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  event text NOT NULL,
  detail text NOT NULL DEFAULT '',
  actor text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT ALL ON public.documents TO service_role;
GRANT SELECT, INSERT ON public.document_events TO authenticated;
GRANT ALL ON public.document_events TO service_role;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view docs" ON public.documents FOR SELECT TO authenticated USING (public.has_perm(company_id,'proposals','view'));
CREATE POLICY "create docs" ON public.documents FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'proposals','create') AND created_by = auth.uid());
CREATE POLICY "edit unsigned docs" ON public.documents FOR UPDATE TO authenticated USING (public.has_perm(company_id,'proposals','edit') AND status <> 'signed') WITH CHECK (public.has_perm(company_id,'proposals','edit') AND status <> 'signed');
CREATE POLICY "delete drafts" ON public.documents FOR DELETE TO authenticated USING (public.has_perm(company_id,'proposals','delete') AND status IN ('draft','voided'));
CREATE POLICY "view events" ON public.document_events FOR SELECT TO authenticated USING (public.has_perm(company_id,'proposals','view'));
CREATE POLICY "add events" ON public.document_events FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'proposals','view') AND EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_id AND d.company_id = document_events.company_id));