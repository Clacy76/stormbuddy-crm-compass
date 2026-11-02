CREATE TABLE public.leadgen_favorites (
 company_id uuid NOT NULL REFERENCES public.companies(id),
 user_id uuid NOT NULL,
 provider_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (company_id,user_id,provider_id)
);
GRANT SELECT,INSERT,DELETE ON public.leadgen_favorites TO authenticated;
GRANT ALL ON public.leadgen_favorites TO service_role;
ALTER TABLE public.leadgen_favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY favorites_read ON public.leadgen_favorites FOR SELECT TO authenticated USING (user_id=auth.uid() AND public.is_member(company_id) AND public.has_perm(company_id,'leads','view'));
CREATE POLICY favorites_add ON public.leadgen_favorites FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid() AND public.is_member(company_id) AND public.has_perm(company_id,'leads','view'));
CREATE POLICY favorites_remove ON public.leadgen_favorites FOR DELETE TO authenticated USING (user_id=auth.uid() AND public.is_member(company_id) AND public.has_perm(company_id,'leads','view'));

CREATE TABLE public.leadgen_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL REFERENCES public.companies(id),
 created_by uuid NOT NULL,
 provider_id uuid NOT NULL,
 provider_name text NOT NULL,
 contact_name text NOT NULL,
 business_name text NOT NULL,
 email text NOT NULL,
 phone text NOT NULL,
 service_area text NOT NULL,
 lead_type text NOT NULL,
 monthly_budget text NOT NULL DEFAULT '',
 message text NOT NULL,
 status text NOT NULL DEFAULT 'awaiting_delivery' CHECK(status IN ('awaiting_delivery','submitted','delivered','failed')),
 remote_id text,
 delivered_at timestamptz,
 receipt_id text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT ON public.leadgen_requests TO authenticated;
GRANT ALL ON public.leadgen_requests TO service_role;
ALTER TABLE public.leadgen_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY requests_read ON public.leadgen_requests FOR SELECT TO authenticated USING (public.is_member(company_id) AND public.has_perm(company_id,'leads','view') AND (created_by=auth.uid() OR public.my_role(company_id) IN ('owner','office')));
CREATE POLICY requests_add ON public.leadgen_requests FOR INSERT TO authenticated WITH CHECK (created_by=auth.uid() AND public.is_member(company_id) AND public.has_perm(company_id,'leads','create') AND status='awaiting_delivery' AND remote_id IS NULL AND delivered_at IS NULL AND receipt_id IS NULL);
CREATE INDEX leadgen_requests_company_time ON public.leadgen_requests(company_id,created_at DESC);

CREATE TABLE public.leadgen_request_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL REFERENCES public.leadgen_requests(id),
 company_id uuid NOT NULL REFERENCES public.companies(id),
 created_by uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('created','follow_up','delivery')),
 body text NOT NULL,
 status text NOT NULL DEFAULT 'awaiting_delivery' CHECK(status IN ('awaiting_delivery','submitted','delivered','failed')),
 receipt_id text,
 delivered_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT ON public.leadgen_request_events TO authenticated;
GRANT ALL ON public.leadgen_request_events TO service_role;
ALTER TABLE public.leadgen_request_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY events_read ON public.leadgen_request_events FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.leadgen_requests r WHERE r.id=request_id AND r.company_id=leadgen_request_events.company_id));
CREATE POLICY events_add ON public.leadgen_request_events FOR INSERT TO authenticated WITH CHECK (created_by=auth.uid() AND kind='follow_up' AND status='awaiting_delivery' AND receipt_id IS NULL AND delivered_at IS NULL AND public.has_perm(company_id,'leads','edit') AND EXISTS(SELECT 1 FROM public.leadgen_requests r WHERE r.id=request_id AND r.company_id=leadgen_request_events.company_id AND (r.created_by=auth.uid() OR public.my_role(r.company_id) IN ('owner','office'))));

CREATE TABLE public.leadgen_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL REFERENCES public.companies(id),
 user_id uuid NOT NULL,
 provider_id uuid NOT NULL,
 author_name text NOT NULL,
 rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
 body text NOT NULL,
 status text NOT NULL DEFAULT 'awaiting_publication' CHECK(status IN ('awaiting_publication','pending_moderation','published','rejected')),
 remote_id text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,user_id,provider_id)
);
GRANT SELECT,INSERT,UPDATE ON public.leadgen_reviews TO authenticated;
GRANT ALL ON public.leadgen_reviews TO service_role;
ALTER TABLE public.leadgen_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY reviews_read ON public.leadgen_reviews FOR SELECT TO authenticated USING (user_id=auth.uid() AND public.is_member(company_id) AND public.has_perm(company_id,'leads','view'));
CREATE POLICY reviews_add ON public.leadgen_reviews FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid() AND public.is_member(company_id) AND public.has_perm(company_id,'leads','create') AND status='awaiting_publication' AND remote_id IS NULL);
CREATE POLICY reviews_edit ON public.leadgen_reviews FOR UPDATE TO authenticated USING (user_id=auth.uid() AND public.is_member(company_id) AND public.has_perm(company_id,'leads','edit')) WITH CHECK(user_id=auth.uid() AND status='awaiting_publication' AND remote_id IS NULL);

CREATE TABLE public.leadgen_platform_roles (
 user_id uuid PRIMARY KEY,
 role text NOT NULL CHECK(role='marketplace_admin'),
 granted_at timestamptz NOT NULL DEFAULT now(),
 granted_by uuid
);
GRANT SELECT ON public.leadgen_platform_roles TO authenticated;
GRANT ALL ON public.leadgen_platform_roles TO service_role;
ALTER TABLE public.leadgen_platform_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_role_read ON public.leadgen_platform_roles FOR SELECT TO authenticated USING(user_id=auth.uid());
COMMENT ON TABLE public.leadgen_platform_roles IS 'Explicit platform marketplace role; company ownership never grants this role. Assignment is privileged only.';
COMMENT ON TABLE public.leadgen_favorites IS 'Private references to source Roof Lead Matchmaker provider UUIDs; not a duplicate provider catalog.';
COMMENT ON TABLE public.leadgen_requests IS 'Delivery state and receipts are server-controlled. Catalog source remains Roof Lead Matchmaker.';