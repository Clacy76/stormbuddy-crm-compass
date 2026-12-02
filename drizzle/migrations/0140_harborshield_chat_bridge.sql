ALTER TABLE public.room_messages ADD COLUMN external_origin text, ADD COLUMN external_message_id text;
ALTER TABLE public.room_messages ADD CONSTRAINT room_messages_external_pair CHECK ((external_origin IS NULL) = (external_message_id IS NULL));
CREATE UNIQUE INDEX room_messages_external_uidx ON public.room_messages(company_id, external_origin, external_message_id) WHERE external_message_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.room_message_external_guard() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.external_origin IS NOT NULL AND auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'External message fields are server-only'; END IF;
  ELSIF NEW.external_origin IS DISTINCT FROM OLD.external_origin OR NEW.external_message_id IS DISTINCT FROM OLD.external_message_id THEN
    RAISE EXCEPTION 'External message fields cannot change';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER room_message_external_guard BEFORE INSERT OR UPDATE ON public.room_messages FOR EACH ROW EXECUTE FUNCTION public.room_message_external_guard();

CREATE TABLE public.harborshield_chat_links (
  binding_id uuid PRIMARY KEY REFERENCES public.harborshield_bindings(id),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  state text NOT NULL DEFAULT 'invited' CHECK (state IN ('invited','active','stopped')),
  started_at timestamptz NOT NULL DEFAULT now(),
  cursor_at timestamptz,
  cursor_id uuid,
  synced_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX harborshield_chat_links_company_idx ON public.harborshield_chat_links(company_id);
GRANT SELECT ON public.harborshield_chat_links TO authenticated;
GRANT ALL ON public.harborshield_chat_links TO service_role;
ALTER TABLE public.harborshield_chat_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read chat link" ON public.harborshield_chat_links FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND EXISTS (
    SELECT 1 FROM public.harborshield_bindings b JOIN public.monitored_properties p ON p.id = b.property_id
    WHERE b.id = harborshield_chat_links.binding_id AND b.company_id = harborshield_chat_links.company_id
      AND public.can_monitor_lead(p.company_id, p.lead_rec_id, 'view')));

CREATE TABLE public.harborshield_chat_deliveries (
  message_id uuid PRIMARY KEY REFERENCES public.room_messages(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id),
  binding_id uuid NOT NULL REFERENCES public.harborshield_bindings(id),
  state text NOT NULL CHECK (state IN ('delivered','failed','ambiguous')),
  remote_message_id text,
  attempts integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX harborshield_chat_deliveries_binding_idx ON public.harborshield_chat_deliveries(binding_id);
CREATE INDEX harborshield_chat_deliveries_company_idx ON public.harborshield_chat_deliveries(company_id);
GRANT SELECT ON public.harborshield_chat_deliveries TO authenticated;
GRANT ALL ON public.harborshield_chat_deliveries TO service_role;
ALTER TABLE public.harborshield_chat_deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read chat deliveries" ON public.harborshield_chat_deliveries FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND EXISTS (
    SELECT 1 FROM public.room_messages m WHERE m.id = harborshield_chat_deliveries.message_id
      AND m.company_id = harborshield_chat_deliveries.company_id AND public.room_staff(m.room_id)));

CREATE OR REPLACE FUNCTION public.harborshield_chat_ingest(_binding uuid, _messages jsonb, _cursor_at timestamptz, _cursor_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b public.harborshield_bindings; c public.harborshield_chat_links; l public.homeowner_links; p public.monitored_properties; r uuid; m jsonb; n integer := 0; added integer;
BEGIN
  SELECT * INTO b FROM public.harborshield_bindings WHERE id = _binding FOR UPDATE;
  IF b.id IS NULL OR b.state = 'revoked' THEN RAISE EXCEPTION 'Connection revoked'; END IF;
  SELECT * INTO c FROM public.harborshield_chat_links WHERE binding_id = b.id FOR UPDATE;
  IF c.binding_id IS NULL OR c.company_id <> b.company_id OR c.state NOT IN ('invited','active') THEN RAISE EXCEPTION 'Chat connection not active'; END IF;
  SELECT * INTO l FROM public.homeowner_links WHERE id = b.homeowner_link_id AND company_id = b.company_id AND revoked_at IS NULL;
  IF l.id IS NULL THEN RAISE EXCEPTION 'Homeowner access removed'; END IF;
  SELECT * INTO p FROM public.monitored_properties WHERE id = b.property_id;
  IF p.id IS NULL OR p.company_id <> b.company_id OR p.lead_rec_id <> l.lead_rec_id THEN RAISE EXCEPTION 'Tenant/lead binding mismatch'; END IF;
  SELECT id INTO r FROM public.project_rooms WHERE company_id = b.company_id AND lead_rec_id = l.lead_rec_id AND kind = 'direct';
  IF r IS NULL THEN RAISE EXCEPTION 'Customer chat room missing'; END IF;
  IF jsonb_typeof(_messages) <> 'array' OR jsonb_array_length(_messages) > 200 THEN RAISE EXCEPTION 'Invalid messages'; END IF;
  FOR m IN SELECT * FROM jsonb_array_elements(_messages) LOOP
    IF coalesce(m->>'id','') = '' OR coalesce(m->>'body','') = '' THEN CONTINUE; END IF;
    INSERT INTO public.room_messages(room_id, company_id, author_id, author_name, author_side, body, created_at, external_origin, external_message_id)
      VALUES (r, b.company_id, coalesce(l.homeowner_id, l.id), left(coalesce(nullif(m->>'sender_name',''), 'Homeowner'), 120), 'homeowner', left(m->>'body', 4000), coalesce((m->>'created_at')::timestamptz, now()), 'harborshield', left(m->>'id', 128))
      ON CONFLICT (company_id, external_origin, external_message_id) WHERE external_message_id IS NOT NULL DO NOTHING;
    GET DIAGNOSTICS added = ROW_COUNT; n := n + added;
  END LOOP;
  UPDATE public.harborshield_chat_links SET state = 'active', cursor_at = coalesce(_cursor_at, cursor_at), cursor_id = coalesce(_cursor_id, cursor_id), synced_at = now(), updated_at = now() WHERE binding_id = b.id;
  IF n > 0 THEN INSERT INTO public.access_audit(company_id, lead_rec_id, actor, action, detail) VALUES (b.company_id, l.lead_rec_id, NULL, 'harborshield_chat_received', jsonb_build_object('binding', b.id, 'messages', n)::text); END IF;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.harborshield_chat_ingest(uuid, jsonb, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.harborshield_chat_ingest(uuid, jsonb, timestamptz, uuid) TO service_role;