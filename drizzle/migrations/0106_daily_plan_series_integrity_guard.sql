CREATE OR REPLACE FUNCTION public.daily_plan_series_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $function$
DECLARE v_key text;
BEGIN
 IF (NEW.series_id IS NULL)<>(NEW.week_start IS NULL) THEN RAISE EXCEPTION 'Weekly series and week start must be stored together'; END IF;
 IF NEW.week_start IS NOT NULL AND (NEW.week_start<>date_trunc('week',NEW.week_start)::date OR NEW.plan_date<NEW.week_start OR NEW.plan_date>NEW.week_start+6) THEN RAISE EXCEPTION 'Daily assignments must remain inside their Monday-Sunday week'; END IF;
 IF jsonb_typeof(NEW.territory)<>'object' OR jsonb_typeof(NEW.goals)<>'object' THEN RAISE EXCEPTION 'Invalid territory or goals'; END IF;
 IF coalesce(nullif(btrim(NEW.territory->>'id'),''),nullif(btrim(NEW.territory->>'label'),'')) IS NOT NULL AND NEW.territory->>'kind' IN ('storm_zone','knock_list') AND (coalesce(btrim(NEW.territory->>'source'),'')='' OR NEW.territory->>'source_date' IS NULL) THEN RAISE EXCEPTION 'Suggested territories require source and source date'; END IF;
 FOREACH v_key IN ARRAY ARRAY['weekly_leads','daily_doors','daily_leads','daily_followups','daily_territories'] LOOP
  IF NEW.goals?v_key AND (jsonb_typeof(NEW.goals->v_key)<>'number' OR (NEW.goals->>v_key)::numeric<0 OR (NEW.goals->>v_key)::numeric>100000 OR trunc((NEW.goals->>v_key)::numeric)<>(NEW.goals->>v_key)::numeric) THEN RAISE EXCEPTION 'Targets must be whole numbers between 0 and 100000'; END IF;
 END LOOP;
 RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS daily_plan_series_guard ON public.daily_plans;
CREATE TRIGGER daily_plan_series_guard BEFORE INSERT OR UPDATE OF plan_date,series_id,week_start,territory,goals ON public.daily_plans FOR EACH ROW EXECUTE FUNCTION public.daily_plan_series_guard();
