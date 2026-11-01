CREATE TABLE public.hail_tiles (
  day date NOT NULL,
  tile_lat smallint NOT NULL,
  tile_lon smallint NOT NULL,
  cells bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tile_lat, tile_lon, day)
);
GRANT SELECT ON public.hail_tiles TO authenticated;
GRANT ALL ON public.hail_tiles TO service_role;
ALTER TABLE public.hail_tiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read public hail data" ON public.hail_tiles FOR SELECT TO authenticated USING (true);

CREATE TABLE public.hail_live (
  tile_lat smallint NOT NULL,
  tile_lon smallint NOT NULL,
  cells bytea NOT NULL,
  valid_at timestamptz NOT NULL,
  PRIMARY KEY (tile_lat, tile_lon)
);
GRANT SELECT ON public.hail_live TO authenticated;
GRANT ALL ON public.hail_live TO service_role;
ALTER TABLE public.hail_live ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read live hail" ON public.hail_live FOR SELECT TO authenticated USING (true);

CREATE TABLE public.hail_ingest (
  day date PRIMARY KEY,
  status text NOT NULL DEFAULT 'done',
  cells integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.hail_ingest TO authenticated;
GRANT ALL ON public.hail_ingest TO service_role;
ALTER TABLE public.hail_ingest ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read hail ingest status" ON public.hail_ingest FOR SELECT TO authenticated USING (true);