-- Buddy Build: widen website request kinds to match the public offering and
-- add update details plus preview/live site links for fulfillment tracking.
ALTER TABLE public.website_requests DROP CONSTRAINT website_requests_kind_check;
ALTER TABLE public.website_requests ADD CONSTRAINT website_requests_kind_check
  CHECK (kind IN ('connect','build','website_review','new_site','rebuild','connect_existing','update'));
ALTER TABLE public.website_requests ADD COLUMN update_details text;
ALTER TABLE public.website_requests ADD COLUMN preview_url text;
ALTER TABLE public.website_requests ADD COLUMN live_url text;
