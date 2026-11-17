CREATE OR REPLACE FUNCTION public.room_inbox(_company uuid)
RETURNS TABLE(room_id uuid, last_body text, last_attachment text, last_at timestamptz, unread_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.id, latest.body, latest.attachment_name, latest.created_at,
    (SELECT count(*) FROM public.room_messages unread
     WHERE unread.room_id = r.id AND unread.author_id <> auth.uid()
       AND unread.created_at > COALESCE((SELECT rr.last_read_at FROM public.room_reads rr WHERE rr.room_id = r.id AND rr.user_id = auth.uid()), 'epoch'::timestamptz))::bigint
  FROM public.project_rooms r
  LEFT JOIN LATERAL (
    SELECT m.body, m.attachment_name, m.created_at FROM public.room_messages m
    WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1
  ) latest ON true
  WHERE r.company_id = _company AND (public.room_staff(r.id) OR public.in_room(r.id));
$$;
REVOKE ALL ON FUNCTION public.room_inbox(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.room_inbox(uuid) TO authenticated;