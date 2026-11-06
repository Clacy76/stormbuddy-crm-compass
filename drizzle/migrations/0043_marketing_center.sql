-- Marketing Center: brand profile, content drafts, paid email campaigns, website service requests.
-- All tenant data is company-scoped and gated by has_perm(company_id,'campaigns',...).

-- Platform-level pricing config (singleton). NULL rate = unconfigured: checkout/sending blocked.
CREATE TABLE public.marketing_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  rate_cents_per_recipient int,
  minimum_cents int,
  monthly_cap_cents int,
  tiers jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.marketing_settings (id) VALUES (1);
GRANT SELECT ON public.marketing_settings TO authenticated;
GRANT ALL ON public.marketing_settings TO service_role;
ALTER TABLE public.marketing_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "authenticated read pricing" ON public.marketing_settings FOR SELECT TO authenticated USING (true);

-- Per-company brand profile used for templates and sender identity.
CREATE TABLE public.marketing_brand (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  from_name text,
  reply_to text,
  postal_address text,
  website_url text,
  logo_url text,
  brand_color text,
  tone text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.marketing_brand TO authenticated;
GRANT ALL ON public.marketing_brand TO service_role;
ALTER TABLE public.marketing_brand ENABLE ROW LEVEL SECURITY;
CREATE POLICY "brand read" ON public.marketing_brand FOR SELECT TO authenticated USING (public.has_perm(company_id, 'campaigns', 'view'));
CREATE POLICY "brand write" ON public.marketing_brand FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));
CREATE POLICY "brand update" ON public.marketing_brand FOR UPDATE TO authenticated USING (public.has_perm(company_id, 'campaigns', 'edit')) WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));

-- Content & calendar drafts (social posts, blog, service pages). Drafts only — no auto-publishing.
CREATE TABLE public.marketing_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('social_post','blog','service_page','email_template')),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','archived')),
  scheduled_for date,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','stormy','job_photo')),
  source_ref text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_content TO authenticated;
GRANT ALL ON public.marketing_content TO service_role;
ALTER TABLE public.marketing_content ENABLE ROW LEVEL SECURITY;
CREATE POLICY "content read" ON public.marketing_content FOR SELECT TO authenticated USING (public.has_perm(company_id, 'campaigns', 'view'));
CREATE POLICY "content write" ON public.marketing_content FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));
CREATE POLICY "content update" ON public.marketing_content FOR UPDATE TO authenticated USING (public.has_perm(company_id, 'campaigns', 'edit')) WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));
CREATE POLICY "content delete" ON public.marketing_content FOR DELETE TO authenticated USING (public.has_perm(company_id, 'campaigns', 'edit'));

-- Paid email campaigns. Credits are created only by the verified Stripe webhook (service role).
CREATE TABLE public.campaign_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  recipients_total int NOT NULL CHECK (recipients_total > 0),
  recipients_used int NOT NULL DEFAULT 0 CHECK (recipients_used >= 0),
  price_cents int NOT NULL CHECK (price_cents >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','depleted','refunded','canceled')),
  stripe_session_id text UNIQUE,
  environment text NOT NULL DEFAULT 'sandbox',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.campaign_credits TO authenticated;
GRANT ALL ON public.campaign_credits TO service_role;
ALTER TABLE public.campaign_credits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "credits read" ON public.campaign_credits FOR SELECT TO authenticated USING (public.has_perm(company_id, 'campaigns', 'view'));

CREATE TABLE public.marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  subject text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  template text NOT NULL DEFAULT 'standard',
  segment text NOT NULL DEFAULT 'all_clients' CHECK (segment IN ('all_clients','leads','customers','past_jobs')),
  recipient_count int NOT NULL DEFAULT 0,
  price_cents int,
  credit_id uuid REFERENCES public.campaign_credits(id),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','quoted','paid','scheduled','sending','sent','canceled','failed')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  test_sent_to text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.marketing_campaigns TO authenticated;
GRANT ALL ON public.marketing_campaigns TO service_role;
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "campaign read" ON public.marketing_campaigns FOR SELECT TO authenticated USING (public.has_perm(company_id, 'campaigns', 'view'));
CREATE POLICY "campaign write" ON public.marketing_campaigns FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));
CREATE POLICY "campaign update" ON public.marketing_campaigns FOR UPDATE TO authenticated USING (public.has_perm(company_id, 'campaigns', 'edit')) WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));

-- Per-recipient delivery rows; unique idempotency key prevents duplicate sends.
CREATE TABLE public.campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  email text NOT NULL,
  name text,
  lead_id text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed','suppressed','canceled')),
  reason text,
  idempotency_key text NOT NULL UNIQUE,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX campaign_recipients_unique_email ON public.campaign_recipients (campaign_id, email);
GRANT SELECT, INSERT, UPDATE ON public.campaign_recipients TO authenticated;
GRANT ALL ON public.campaign_recipients TO service_role;
ALTER TABLE public.campaign_recipients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "recipient read" ON public.campaign_recipients FOR SELECT TO authenticated USING (public.has_perm(company_id, 'campaigns', 'view'));
CREATE POLICY "recipient write" ON public.campaign_recipients FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));
CREATE POLICY "recipient update" ON public.campaign_recipients FOR UPDATE TO authenticated USING (public.has_perm(company_id, 'campaigns', 'edit')) WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));

-- Local suppression copy from provider webhooks (provider remains the authority; rechecked at send time).
CREATE TABLE public.marketing_suppressions (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  email text NOT NULL,
  source text NOT NULL,
  since timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, email)
);
GRANT SELECT ON public.marketing_suppressions TO authenticated;
GRANT ALL ON public.marketing_suppressions TO service_role;
ALTER TABLE public.marketing_suppressions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "suppression read" ON public.marketing_suppressions FOR SELECT TO authenticated USING (public.has_perm(company_id, 'campaigns', 'view'));

-- Website service requests (connect existing site or build/rebuild). Real fulfillment workflow.
CREATE TABLE public.website_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('connect','build')),
  domain text,
  services text,
  branding jsonb NOT NULL DEFAULT '{}'::jsonb,
  service_areas text,
  gallery_urls text[] NOT NULL DEFAULT '{}',
  lead_routing text,
  migration_notes text,
  package text,
  quoted_price_cents int,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','quoted','in_progress','delivered','canceled')),
  admin_notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.website_requests TO authenticated;
GRANT ALL ON public.website_requests TO service_role;
ALTER TABLE public.website_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "website read" ON public.website_requests FOR SELECT TO authenticated USING (public.has_perm(company_id, 'campaigns', 'view'));
CREATE POLICY "website write" ON public.website_requests FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));
CREATE POLICY "website update" ON public.website_requests FOR UPDATE TO authenticated USING (public.has_perm(company_id, 'campaigns', 'edit')) WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit'));

-- Audit log for marketing actions.
CREATE TABLE public.marketing_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  actor uuid,
  action text NOT NULL,
  entity text,
  entity_id text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.marketing_events TO authenticated;
GRANT ALL ON public.marketing_events TO service_role;
ALTER TABLE public.marketing_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "events read" ON public.marketing_events FOR SELECT TO authenticated USING (public.has_perm(company_id, 'campaigns', 'view'));
CREATE POLICY "events write" ON public.marketing_events FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, 'campaigns', 'view'));
