CREATE TABLE public.buddy_messages(
  id bigint generated always as identity primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);
GRANT SELECT, INSERT, DELETE ON public.buddy_messages TO anon, authenticated;
GRANT ALL ON public.buddy_messages TO service_role;
ALTER TABLE public.buddy_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "buddy messages readable" ON public.buddy_messages FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "buddy messages writable" ON public.buddy_messages FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "buddy messages clearable" ON public.buddy_messages FOR DELETE TO anon, authenticated USING (true);

CREATE TABLE public.proposals(
  id bigint generated always as identity primary key,
  address text not null,
  customer text not null default '',
  summary text not null default '',
  body text not null default '',
  photos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.proposals TO anon, authenticated;
GRANT ALL ON public.proposals TO service_role;
ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "proposals readable" ON public.proposals FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "proposals writable" ON public.proposals FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "proposals updatable" ON public.proposals FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "proposals deletable" ON public.proposals FOR DELETE TO anon, authenticated USING (true);