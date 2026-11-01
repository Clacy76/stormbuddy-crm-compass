-- The chat's "clear" action needs to be able to remove the saved conversation.
GRANT DELETE ON public.buddy_conversation TO anon, authenticated;
CREATE POLICY "conversation clearable" ON public.buddy_conversation FOR DELETE TO anon, authenticated USING (true);