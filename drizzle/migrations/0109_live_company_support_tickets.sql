CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  requester_id uuid NOT NULL,
  subject text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  priority text NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Low','Normal','High','Urgent')),
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Pending','Resolved')),
  assigned_to uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;

CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  body text NOT NULL,
  internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.support_messages TO authenticated;
GRANT ALL ON public.support_messages TO service_role;

CREATE INDEX support_tickets_company_idx ON public.support_tickets(company_id, updated_at DESC);
CREATE INDEX support_tickets_requester_idx ON public.support_tickets(requester_id, updated_at DESC);
CREATE INDEX support_messages_ticket_idx ON public.support_messages(ticket_id, created_at);

CREATE OR REPLACE FUNCTION public.can_support_ticket(_ticket uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.support_tickets t
    WHERE t.id = _ticket AND (
      t.requester_id = auth.uid()
      OR public.is_super_admin()
      OR EXISTS (
        SELECT 1 FROM public.company_members m
        WHERE m.company_id = t.company_id AND m.user_id = auth.uid() AND m.role IN ('owner','admin')
      )
    )
  )
$$;

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized support ticket read" ON public.support_tickets
  FOR SELECT TO authenticated USING (public.can_support_ticket(id));
CREATE POLICY "Authorized support message read" ON public.support_messages
  FOR SELECT TO authenticated USING (
    public.can_support_ticket(ticket_id)
    AND (
      NOT internal OR author_id = auth.uid() OR public.is_super_admin()
      OR EXISTS (
        SELECT 1 FROM public.support_tickets t JOIN public.company_members m ON m.company_id = t.company_id
        WHERE t.id = ticket_id AND m.user_id = auth.uid() AND m.role IN ('owner','admin')
      )
    )
  );

CREATE OR REPLACE FUNCTION public.create_support_ticket(_company uuid, _subject text, _details text, _category text DEFAULT 'General', _priority text DEFAULT 'Normal')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ticket_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = _company AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'You are not a member of this company';
  END IF;
  IF EXISTS (SELECT 1 FROM public.companies WHERE id = _company AND is_sandbox) THEN
    RAISE EXCEPTION 'Training support stays inside the sandbox and is not sent to the live support queue';
  END IF;
  IF length(trim(_subject)) < 3 OR length(_subject) > 160 THEN RAISE EXCEPTION 'Enter a subject from 3 to 160 characters'; END IF;
  IF length(trim(_details)) < 1 OR length(_details) > 8000 THEN RAISE EXCEPTION 'Enter details up to 8,000 characters'; END IF;
  IF length(_category) > 80 OR _priority NOT IN ('Low','Normal','High','Urgent') THEN RAISE EXCEPTION 'Invalid support category or priority'; END IF;
  INSERT INTO public.support_tickets(company_id,requester_id,subject,category,priority)
    VALUES(_company,auth.uid(),trim(_subject),trim(_category),_priority) RETURNING id INTO ticket_id;
  INSERT INTO public.support_messages(ticket_id,author_id,body) VALUES(ticket_id,auth.uid(),trim(_details));
  RETURN ticket_id;
END $$;

CREATE OR REPLACE FUNCTION public.reply_support_ticket(_ticket uuid, _body text, _internal boolean DEFAULT false, _status text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.support_tickets%ROWTYPE; message_id uuid; is_requester boolean; is_staff boolean;
BEGIN
  SELECT * INTO t FROM public.support_tickets WHERE id = _ticket FOR UPDATE;
  IF t.id IS NULL THEN RAISE EXCEPTION 'Support request not found'; END IF;
  is_requester := t.requester_id = auth.uid();
  is_staff := public.is_super_admin() OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = t.company_id AND user_id = auth.uid() AND role IN ('owner','admin'));
  IF NOT is_requester AND NOT is_staff THEN RAISE EXCEPTION 'You cannot reply to this support request'; END IF;
  IF length(trim(_body)) < 1 OR length(_body) > 8000 THEN RAISE EXCEPTION 'Enter a reply up to 8,000 characters'; END IF;
  IF _internal AND NOT is_staff THEN RAISE EXCEPTION 'Only support staff can add internal notes'; END IF;
  IF _status IS NOT NULL AND (NOT is_staff OR _status NOT IN ('Open','Pending','Resolved')) THEN RAISE EXCEPTION 'Only support staff can set a valid status'; END IF;
  INSERT INTO public.support_messages(ticket_id,author_id,body,internal) VALUES(_ticket,auth.uid(),trim(_body),_internal) RETURNING id INTO message_id;
  UPDATE public.support_tickets SET status = COALESCE(_status, CASE WHEN is_requester AND NOT is_staff THEN 'Open' ELSE 'Pending' END), assigned_to = CASE WHEN public.is_super_admin() THEN auth.uid() ELSE assigned_to END, updated_at = now() WHERE id = _ticket;
  IF NOT _internal AND NOT is_requester THEN
    INSERT INTO public.app_notifications(company_id,recipient_id,kind,title,body,href,metadata)
      VALUES(t.company_id,t.requester_id,'support','Support reply: '||t.subject,'StormBuddy support replied to your request.','/dashboard/support',jsonb_build_object('ticketId',_ticket));
  END IF;
  RETURN message_id;
END $$;

REVOKE ALL ON FUNCTION public.can_support_ticket(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.create_support_ticket(uuid,text,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.reply_support_ticket(uuid,text,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_support_ticket(uuid) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_support_ticket(uuid,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reply_support_ticket(uuid,text,boolean,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_support_ticket(uuid,text,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reply_support_ticket(uuid,text,boolean,text) TO service_role;