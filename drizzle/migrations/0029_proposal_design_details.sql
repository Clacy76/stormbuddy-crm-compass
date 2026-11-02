ALTER TABLE public.proposals ADD COLUMN IF NOT EXISTS details jsonb;
ALTER TABLE public.proposals ADD COLUMN IF NOT EXISTS lead_rec_id text;