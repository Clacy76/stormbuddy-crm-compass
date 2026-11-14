ALTER TABLE public.roof_measurements
  ADD COLUMN source_report_id uuid REFERENCES public.roof_measurements(id),
  ADD COLUMN source_building_id text,
  ADD COLUMN source_building_name text,
  ADD COLUMN source_building_center jsonb,
  ADD COLUMN source_raw jsonb,
  ADD COLUMN building_match_status text NOT NULL DEFAULT 'unverified',
  ADD COLUMN building_match_confirmed_by uuid,
  ADD COLUMN building_match_confirmed_at timestamptz,
  ADD COLUMN trace_edges jsonb,
  ADD COLUMN trace_edge_totals jsonb,
  ADD COLUMN trace_metadata jsonb;

ALTER TABLE public.roof_measurements
  ADD CONSTRAINT roof_measurements_building_match_status_check
  CHECK (building_match_status IN ('unverified', 'confirmed', 'rejected'));

COMMENT ON COLUMN public.roof_measurements.source_raw IS 'Original unmodified Google Solar buildingInsights response for provenance; never benchmark-adjusted.';
COMMENT ON COLUMN public.roof_measurements.source_building_center IS 'Solar building center, distinct from the geocoder coordinates stored in lat/lng.';
COMMENT ON COLUMN public.roof_measurements.trace_edges IS 'Classified georeferenced traced edges with ground/3D lengths and shared-edge deduplication; null means no reviewed edge geometry.';
COMMENT ON COLUMN public.roof_measurements.trace_metadata IS 'Tracing provenance, including unknown tracing-imagery date and edge-review status; Solar imagery metadata is not tracing-imagery metadata.';