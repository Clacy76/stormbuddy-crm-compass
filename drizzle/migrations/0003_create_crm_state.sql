CREATE TABLE public.crm_state (id text PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.crm_state TO anon, authenticated;
GRANT ALL ON public.crm_state TO service_role;
ALTER TABLE public.crm_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "crm state readable" ON public.crm_state FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "crm state writable" ON public.crm_state FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "crm state updatable" ON public.crm_state FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);