ALTER TABLE public.daily_activity_logs
  ADD COLUMN phone_calls_made integer,
  ADD CONSTRAINT daily_activity_phone_calls_valid CHECK (phone_calls_made IS NULL OR phone_calls_made BETWEEN 0 AND 100000);
COMMENT ON COLUMN public.daily_activity_logs.phone_calls_made IS 'Optional self-reported manual call count. NULL means not reported; never infer calls from acknowledgement or meeting joins.';

CREATE OR REPLACE FUNCTION public.daily_team_plan_title_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
BEGIN
  IF NEW.title IS NULL OR btrim(NEW.title)='' OR lower(btrim(NEW.title))='daily team plan' THEN
    NEW.title:='Daily Team Plan';
  END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER daily_team_plan_title_valid BEFORE INSERT OR UPDATE OF title ON public.daily_plans
FOR EACH ROW EXECUTE FUNCTION public.daily_team_plan_title_guard();

CREATE OR REPLACE FUNCTION public.daily_outbound_call_activity(_company uuid,_from date,_to date)
RETURNS TABLE(user_id uuid,call_key text,created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_operational(_company) OR NOT public.is_member(_company) THEN
    RAISE EXCEPTION 'Not authorized for this company activity';
  END IF;
  IF _from IS NULL OR _to IS NULL OR _to<_from OR _to>_from+45 THEN
    RAISE EXCEPTION 'Call activity window must be between 0 and 45 days';
  END IF;
  RETURN QUERY
  SELECT c.created_by,oc.call_sid,oc.created_at
  FROM public.outbound_calls oc
  JOIN public.outbound_campaigns c ON c.id=oc.campaign_id AND c.company_id=oc.company_id
  WHERE oc.company_id=_company AND oc.mode='live' AND oc.call_sid IS NOT NULL
    AND oc.created_at>=(_from-1)::timestamptz AND oc.created_at<(_to+2)::timestamptz
    AND (
      public.has_company_role(_company,ARRAY['owner','admin'])
      OR c.created_by=auth.uid()
      OR public.daily_activity_manager(_company,c.created_by)
    );
END $function$;
REVOKE ALL ON FUNCTION public.daily_outbound_call_activity(uuid,date,date) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.daily_outbound_call_activity(uuid,date,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.daily_outbound_call_activity(uuid,date,date) TO service_role;