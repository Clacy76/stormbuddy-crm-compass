CREATE TABLE public.buddy_conversation(
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
GRANT SELECT, INSERT, UPDATE ON public.buddy_conversation TO anon, authenticated;
GRANT ALL ON public.buddy_conversation TO service_role;
ALTER TABLE public.buddy_conversation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "conversation readable" ON public.buddy_conversation FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "conversation writable" ON public.buddy_conversation FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "conversation updatable" ON public.buddy_conversation FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

COMMENT ON TABLE public.buddy_messages IS 'DEPRECATED: replaced by public.buddy_conversation, which stores the whole chat in one row.';