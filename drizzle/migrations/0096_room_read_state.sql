CREATE TABLE public.room_reads (
  user_id uuid NOT NULL,
  room_id uuid NOT NULL REFERENCES public.project_rooms(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, room_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.room_reads TO authenticated;
GRANT ALL ON public.room_reads TO service_role;
ALTER TABLE public.room_reads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own read markers" ON public.room_reads FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND (public.room_staff(room_id) OR public.in_room(room_id)));