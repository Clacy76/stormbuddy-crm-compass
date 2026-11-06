CREATE OR REPLACE FUNCTION public.can_monitor_lead(_company uuid,_lead text,_action text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.crm_records r WHERE r.company_id=_company AND r.kind='leads' AND r.rec_id=_lead AND public.row_allowed(r.company_id,r.kind,_action,r.owner_id,r.assignees)) $$;
REVOKE ALL ON FUNCTION public.can_monitor_lead(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_monitor_lead(uuid,text,text) TO authenticated;
CREATE TABLE public.monitored_properties(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL REFERENCES public.companies(id),lead_rec_id text NOT NULL,address text NOT NULL,latitude double precision,longitude double precision,location_confirmed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(company_id,lead_rec_id));
GRANT SELECT ON public.monitored_properties TO authenticated; GRANT ALL ON public.monitored_properties TO service_role;
ALTER TABLE public.monitored_properties ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property scoped reads" ON public.monitored_properties FOR SELECT TO authenticated USING(public.can_monitor_lead(company_id,lead_rec_id,'view') OR public.is_homeowner(company_id,lead_rec_id));
CREATE TABLE public.property_monitoring_consents(property_id uuid NOT NULL REFERENCES public.monitored_properties(id),homeowner_link_id uuid NOT NULL REFERENCES public.homeowner_links(id),company_id uuid NOT NULL,homeowner_id uuid NOT NULL,monitoring boolean NOT NULL DEFAULT false,email boolean NOT NULL DEFAULT false,sms boolean NOT NULL DEFAULT false,call boolean NOT NULL DEFAULT false,disclosure_version text NOT NULL DEFAULT 'monitoring-v1',changed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(property_id,homeowner_link_id));
GRANT SELECT ON public.property_monitoring_consents TO authenticated; GRANT ALL ON public.property_monitoring_consents TO service_role;
ALTER TABLE public.property_monitoring_consents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "consent scoped reads" ON public.property_monitoring_consents FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.monitored_properties p WHERE p.id=property_id AND p.company_id=property_monitoring_consents.company_id AND (public.can_monitor_lead(p.company_id,p.lead_rec_id,'view') OR (homeowner_id=auth.uid() AND public.is_homeowner(p.company_id,p.lead_rec_id)))));
CREATE TABLE public.property_storm_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL,property_id uuid NOT NULL REFERENCES public.monitored_properties(id),source text NOT NULL DEFAULT 'NOAA MRMS',event_key text NOT NULL,observed_at timestamptz NOT NULL,hail_inches numeric NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(property_id,event_key));
GRANT SELECT ON public.property_storm_events TO authenticated; GRANT ALL ON public.property_storm_events TO service_role;
ALTER TABLE public.property_storm_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "storm event scoped reads" ON public.property_storm_events FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.monitored_properties p WHERE p.id=property_id AND p.company_id=property_storm_events.company_id AND (public.can_monitor_lead(p.company_id,p.lead_rec_id,'view') OR (public.is_homeowner(p.company_id,p.lead_rec_id) AND EXISTS(SELECT 1 FROM public.property_monitoring_consents c JOIN public.homeowner_links l ON l.id=c.homeowner_link_id WHERE c.property_id=p.id AND c.homeowner_id=auth.uid() AND c.monitoring AND l.revoked_at IS NULL AND l.accepted_at IS NOT NULL)))));
CREATE TABLE public.first_on_door_entitlements(company_id uuid PRIMARY KEY REFERENCES public.companies(id),subscription_reference text NOT NULL,verified_at timestamptz NOT NULL,valid_until timestamptz NOT NULL,active boolean NOT NULL DEFAULT false);
GRANT SELECT ON public.first_on_door_entitlements TO authenticated; GRANT ALL ON public.first_on_door_entitlements TO service_role;
ALTER TABLE public.first_on_door_entitlements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "entitlement company read" ON public.first_on_door_entitlements FOR SELECT TO authenticated USING(public.has_company_role(company_id,ARRAY['owner','office']));
CREATE OR REPLACE FUNCTION public.register_monitored_property(_company uuid,_lead text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.crm_records; pid uuid;
BEGIN
 IF NOT public.can_monitor_lead(_company,_lead,'edit') THEN RAISE EXCEPTION 'Not allowed'; END IF;
 SELECT * INTO r FROM public.crm_records WHERE company_id=_company AND kind='leads' AND rec_id=_lead;
 IF length(coalesce(r.data->>'address',''))=0 THEN RAISE EXCEPTION 'Property address required'; END IF;
 INSERT INTO public.monitored_properties(company_id,lead_rec_id,address) VALUES(_company,_lead,left(r.data->>'address',300)) ON CONFLICT(company_id,lead_rec_id) DO NOTHING RETURNING id INTO pid;
 IF pid IS NULL THEN SELECT id INTO pid FROM public.monitored_properties WHERE company_id=_company AND lead_rec_id=_lead; ELSE INSERT INTO public.access_audit(company_id,lead_rec_id,actor,action,detail) VALUES(_company,_lead,auth.uid(),'monitoring_property_registered',pid::text); END IF;
 RETURN pid;
END $$;
CREATE OR REPLACE FUNCTION public.set_property_monitoring_consent(_property uuid,_monitoring boolean,_email boolean,_sms boolean,_call boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.monitored_properties; l public.homeowner_links;
BEGIN
 SELECT * INTO p FROM public.monitored_properties WHERE id=_property FOR UPDATE;
 SELECT * INTO l FROM public.homeowner_links WHERE company_id=p.company_id AND lead_rec_id=p.lead_rec_id AND homeowner_id=auth.uid() AND accepted_at IS NOT NULL AND revoked_at IS NULL ORDER BY accepted_at DESC LIMIT 1;
 IF l.id IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Verified enrolled homeowner required'; END IF;
 INSERT INTO public.property_monitoring_consents(property_id,homeowner_link_id,company_id,homeowner_id,monitoring,email,sms,call) VALUES(p.id,l.id,p.company_id,auth.uid(),_monitoring,_email,_sms,_call) ON CONFLICT(property_id,homeowner_link_id) DO UPDATE SET monitoring=_monitoring,email=_email,sms=_sms,call=_call,changed_at=now();
 INSERT INTO public.access_audit(company_id,lead_rec_id,actor,action,detail) VALUES(p.company_id,p.lead_rec_id,auth.uid(),'monitoring_consent_changed',jsonb_build_object('property',p.id,'monitoring',_monitoring,'email',_email,'sms',_sms,'call',_call,'version','monitoring-v1')::text);
END $$;
CREATE OR REPLACE FUNCTION public.confirm_monitoring_location(_property uuid,_lat double precision,_lng double precision) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.monitored_properties;
BEGIN
 SELECT * INTO p FROM public.monitored_properties WHERE id=_property FOR UPDATE;
 IF NOT public.is_homeowner(p.company_id,p.lead_rec_id) THEN RAISE EXCEPTION 'Enrolled homeowner required'; END IF;
 IF _lat IS NULL OR _lng IS NULL OR NOT (_lat BETWEEN -85 AND 85 AND _lng BETWEEN -180 AND 180) THEN RAISE EXCEPTION 'Invalid coordinates'; END IF;
 UPDATE public.monitored_properties SET latitude=_lat,longitude=_lng,location_confirmed_at=now() WHERE id=p.id;
 INSERT INTO public.access_audit(company_id,lead_rec_id,actor,action,detail) VALUES(p.company_id,p.lead_rec_id,auth.uid(),'monitoring_location_confirmed',p.id::text);
END $$;
CREATE OR REPLACE FUNCTION public.sync_property_storm_events(_property uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.monitored_properties; n integer; a public.hail_live; i integer; best numeric:=0; clat double precision; clng double precision; stamp timestamptz;
BEGIN
 SELECT * INTO p FROM public.monitored_properties WHERE id=_property FOR UPDATE;
 IF NOT (public.can_monitor_lead(p.company_id,p.lead_rec_id,'view') OR public.is_homeowner(p.company_id,p.lead_rec_id)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
 IF p.location_confirmed_at IS NULL OR NOT EXISTS(SELECT 1 FROM public.property_monitoring_consents c JOIN public.homeowner_links l ON l.id=c.homeowner_link_id WHERE c.property_id=p.id AND c.company_id=p.company_id AND c.monitoring AND c.homeowner_id=l.homeowner_id AND l.accepted_at IS NOT NULL AND l.revoked_at IS NULL) THEN RAISE EXCEPTION 'Monitoring consent and confirmed location required'; END IF;
 FOR a IN SELECT * FROM public.hail_live WHERE tile_lat BETWEEN floor(p.latitude-0.02) AND floor(p.latitude+0.02) AND tile_lon BETWEEN floor(p.longitude-0.02) AND floor(p.longitude+0.02) AND valid_at>now()-interval '26 hours' LOOP
  i:=0; WHILE i+2<length(a.cells) LOOP
   clat:=a.tile_lat+(get_byte(a.cells,i)+0.5)/100.0; clng:=a.tile_lon+(get_byte(a.cells,i+1)+0.5)/100.0;
   IF 3958.7613*2*asin(sqrt(least(1.0,power(sin(radians(clat-p.latitude)/2),2)+cos(radians(p.latitude))*cos(radians(clat))*power(sin(radians(clng-p.longitude)/2),2))))<=0.5 AND get_byte(a.cells,i+2)/20.0>best THEN best:=get_byte(a.cells,i+2)/20.0; stamp:=a.valid_at; END IF;
   i:=i+3;
  END LOOP;
 END LOOP;
 IF best<0.5 OR stamp IS NULL THEN RETURN 0; END IF;
 INSERT INTO public.property_storm_events(company_id,property_id,event_key,observed_at,hail_inches) VALUES(p.company_id,p.id,'mrms-rolling24h:'||(stamp AT TIME ZONE 'UTC')::date,stamp,best) ON CONFLICT(property_id,event_key) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n>0 THEN INSERT INTO public.access_audit(company_id,lead_rec_id,actor,action,detail) VALUES(p.company_id,p.lead_rec_id,auth.uid(),'property_storm_detected',jsonb_build_object('property',p.id,'source','NOAA MRMS','product_time',stamp,'estimated_inches',best)::text); END IF;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.register_monitored_property(uuid,text),public.set_property_monitoring_consent(uuid,boolean,boolean,boolean,boolean),public.confirm_monitoring_location(uuid,double precision,double precision),public.sync_property_storm_events(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.register_monitored_property(uuid,text),public.set_property_monitoring_consent(uuid,boolean,boolean,boolean,boolean),public.confirm_monitoring_location(uuid,double precision,double precision),public.sync_property_storm_events(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.monitoring_link_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NEW.revoked_at IS DISTINCT FROM OLD.revoked_at AND NEW.revoked_at IS NOT NULL THEN UPDATE public.property_monitoring_consents SET monitoring=false,email=false,sms=false,call=false,changed_at=now() WHERE homeowner_link_id=NEW.id; INSERT INTO public.access_audit(company_id,lead_rec_id,actor,action,detail) VALUES(NEW.company_id,NEW.lead_rec_id,auth.uid(),'monitoring_enrollment_revoked',NEW.id::text); END IF; RETURN NEW; END $$;
CREATE TRIGGER monitoring_link_revocation AFTER UPDATE OF revoked_at ON public.homeowner_links FOR EACH ROW EXECUTE FUNCTION public.monitoring_link_guard();