CREATE TABLE public.company_meeting_connections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
 host_user_id uuid NOT NULL, provider text NOT NULL CHECK(provider IN ('microsoft_teams','zoom')), gateway_subject uuid NOT NULL UNIQUE,
 connection_key_ciphertext text NOT NULL, account_label text, reconnect_required boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(company_id,host_user_id,provider));
GRANT ALL ON public.company_meeting_connections TO service_role;
ALTER TABLE public.company_meeting_connections ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.company_meeting_oauth_states (
 state uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE, host_user_id uuid NOT NULL,
 provider text NOT NULL CHECK(provider='microsoft_teams'), gateway_subject uuid NOT NULL, expires_at timestamptz NOT NULL,
 used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.company_meeting_oauth_states TO service_role;
ALTER TABLE public.company_meeting_oauth_states ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sales_meetings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
 host_user_id uuid NOT NULL, provider text NOT NULL CHECK(provider IN ('microsoft_teams','zoom','manual')),
 provider_meeting_id text, join_url text NOT NULL, title text NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 timezone text NOT NULL, agenda text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published')),
 audience_type text NOT NULL CHECK(audience_type IN ('company','team','members')), team_id uuid REFERENCES public.teams(id), member_ids uuid[] NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(ends_at>starts_at), CHECK((provider='manual')=(provider_meeting_id IS NULL)), UNIQUE(company_id,provider,provider_meeting_id));
GRANT SELECT ON public.sales_meetings TO authenticated;
GRANT ALL ON public.sales_meetings TO service_role;
ALTER TABLE public.sales_meetings ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sales_meeting_recipients (
 meeting_id uuid NOT NULL REFERENCES public.sales_meetings(id) ON DELETE CASCADE,
 company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE, user_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(meeting_id,user_id));
GRANT SELECT ON public.sales_meeting_recipients TO authenticated;
GRANT ALL ON public.sales_meeting_recipients TO service_role;
ALTER TABLE public.sales_meeting_recipients ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.has_company_role_for(_user uuid,_company uuid,_roles text[]) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT EXISTS(SELECT 1 FROM public.company_members WHERE company_id=_company AND user_id=_user AND role=ANY(_roles));
$fn$;
CREATE OR REPLACE FUNCTION public.sales_meeting_host_scope_for(_user uuid,_company uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT CASE WHEN public.has_company_role_for(_user,_company,ARRAY['owner','admin']) THEN 'company'
 WHEN EXISTS(SELECT 1 FROM public.company_members cm WHERE cm.company_id=_company AND cm.user_id=_user AND cm.role IN('sales_manager','pm'))
 AND EXISTS(SELECT 1 FROM public.teams t WHERE t.company_id=_company AND t.manager_id=_user) THEN 'managed_teams' ELSE 'none' END
$fn$;
CREATE OR REPLACE FUNCTION public.sales_meeting_host_scope(_company uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$ SELECT public.sales_meeting_host_scope_for(auth.uid(),_company) $fn$;
CREATE OR REPLACE FUNCTION public.can_host_sales_meeting(_company uuid,_audience text,_team uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_scope text:=public.sales_meeting_host_scope(_company); BEGIN
 IF v_scope='company' THEN RETURN true; END IF;
 RETURN v_scope='managed_teams' AND _audience='team' AND _team IS NOT NULL AND public.daily_team_manager(_company,_team);
END $fn$;
CREATE OR REPLACE FUNCTION public.can_manage_sales_meeting(_meeting uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT EXISTS(SELECT 1 FROM public.sales_meetings m WHERE m.id=_meeting AND (public.sales_meeting_host_scope(m.company_id)='company' OR (m.host_user_id=auth.uid() AND public.sales_meeting_host_scope(m.company_id)='managed_teams')));
$fn$;
CREATE OR REPLACE FUNCTION public.is_sales_meeting_recipient(_meeting uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $fn$
 SELECT EXISTS(SELECT 1 FROM public.sales_meeting_recipients r JOIN public.sales_meetings m ON m.id=r.meeting_id WHERE r.meeting_id=_meeting AND r.user_id=auth.uid() AND m.status='published');
$fn$;
CREATE POLICY sales_meetings_read ON public.sales_meetings FOR SELECT TO authenticated USING(public.sales_meeting_host_scope(company_id)='company' OR (host_user_id=auth.uid() AND public.sales_meeting_host_scope(company_id)='managed_teams') OR public.is_sales_meeting_recipient(id));
CREATE POLICY sales_meeting_recipients_read ON public.sales_meeting_recipients FOR SELECT TO authenticated USING(public.can_manage_sales_meeting(meeting_id) OR (user_id=auth.uid() AND public.is_sales_meeting_recipient(meeting_id)));
CREATE OR REPLACE FUNCTION public.replace_sales_meeting_recipients(_meeting uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE m public.sales_meetings; BEGIN SELECT * INTO m FROM public.sales_meetings WHERE id=_meeting; IF NOT FOUND THEN RAISE EXCEPTION 'Meeting not found'; END IF;
 DELETE FROM public.sales_meeting_recipients WHERE meeting_id=_meeting;
 INSERT INTO public.sales_meeting_recipients(meeting_id,company_id,user_id)
 SELECT m.id,m.company_id,cm.user_id FROM public.company_members cm LEFT JOIN public.team_members tm ON tm.company_id=cm.company_id AND tm.user_id=cm.user_id AND tm.team_id=m.team_id
 WHERE cm.company_id=m.company_id AND (m.audience_type='company' OR (m.audience_type='team' AND tm.user_id IS NOT NULL) OR (m.audience_type='members' AND cm.user_id=ANY(m.member_ids))) ON CONFLICT DO NOTHING;
END $fn$;
CREATE OR REPLACE FUNCTION public.publish_sales_meeting(_meeting uuid) RETURNS public.sales_meetings
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE m public.sales_meetings; v_count integer; BEGIN
 IF auth.uid() IS NULL OR NOT public.can_manage_sales_meeting(_meeting) THEN RAISE EXCEPTION 'Not authorized to publish this meeting'; END IF;
 SELECT * INTO m FROM public.sales_meetings WHERE id=_meeting FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Meeting not found'; END IF;
 IF m.status='published' THEN RETURN m; END IF;
 UPDATE public.sales_meetings SET status='published',updated_at=now() WHERE id=m.id RETURNING * INTO m;
 PERFORM public.replace_sales_meeting_recipients(m.id);
 SELECT count(*) INTO v_count FROM public.sales_meeting_recipients WHERE meeting_id=m.id; IF v_count=0 THEN RAISE EXCEPTION 'This meeting has no recipients'; END IF;
 INSERT INTO public.app_notifications(company_id,recipient_id,kind,title,body,href,metadata)
 SELECT m.company_id,r.user_id,'sales_meeting_published','Sales meeting published',m.title||' · '||m.starts_at::text||' · '||m.timezone,'/dashboard/plan',jsonb_build_object('meeting_id',m.id)
 FROM public.sales_meeting_recipients r WHERE r.meeting_id=m.id AND r.user_id<>auth.uid();
 INSERT INTO public.access_audit(company_id,actor,action,detail) VALUES(m.company_id,auth.uid(),'sales_meeting_published',jsonb_build_object('meeting_id',m.id,'provider',m.provider)::text);
 RETURN m;
END $fn$;
CREATE OR REPLACE FUNCTION public.create_manual_sales_meeting(_company uuid,_payload jsonb) RETURNS public.sales_meetings
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE m public.sales_meetings; v_audience text:=_payload->>'audience_type'; v_team uuid:=nullif(_payload->>'team_id','')::uuid; v_members uuid[]:='{}'; BEGIN
 IF auth.uid() IS NULL OR NOT public.can_host_sales_meeting(_company,v_audience,v_team) THEN RAISE EXCEPTION 'Not authorized to host for this audience'; END IF;
 IF coalesce(_payload->>'join_url','')!~'^https://' OR length(_payload->>'join_url')>2048 THEN RAISE EXCEPTION 'A manual HTTPS meeting link is required'; END IF;
 SELECT coalesce(array_agg(DISTINCT value::uuid),'{}') INTO v_members FROM jsonb_array_elements_text(coalesce(_payload->'member_ids','[]'::jsonb));
 IF v_audience='members' AND (cardinality(v_members)=0 OR EXISTS(SELECT 1 FROM unnest(v_members) u LEFT JOIN public.company_members cm ON cm.company_id=_company AND cm.user_id=u WHERE cm.user_id IS NULL)) THEN RAISE EXCEPTION 'Recipients must be company members'; END IF;
 INSERT INTO public.sales_meetings(company_id,host_user_id,provider,join_url,title,starts_at,ends_at,timezone,agenda,audience_type,team_id,member_ids)
 VALUES(_company,auth.uid(),'manual',_payload->>'join_url',_payload->>'title',(_payload->>'starts_at')::timestamptz,(_payload->>'ends_at')::timestamptz,_payload->>'timezone',coalesce(_payload->>'agenda',''),v_audience,v_team,v_members) RETURNING * INTO m;
 PERFORM public.replace_sales_meeting_recipients(m.id);
 INSERT INTO public.access_audit(company_id,actor,action,detail) VALUES(_company,auth.uid(),'sales_meeting_manual_created',jsonb_build_object('meeting_id',m.id)::text);
 RETURN m;
END $fn$;
CREATE OR REPLACE FUNCTION public.create_provider_sales_meeting(_host uuid,_company uuid,_payload jsonb) RETURNS public.sales_meetings
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE m public.sales_meetings; v_audience text:=_payload->>'audience_type'; v_team uuid:=nullif(_payload->>'team_id','')::uuid; v_members uuid[]:='{}'; v_scope text:=public.sales_meeting_host_scope_for(_host,_company); BEGIN
 IF v_scope='none' OR (v_scope='managed_teams' AND (v_audience<>'team' OR NOT EXISTS(SELECT 1 FROM public.teams WHERE id=v_team AND company_id=_company AND manager_id=_host))) THEN RAISE EXCEPTION 'Not authorized to host for this audience'; END IF;
 IF _payload->>'provider' NOT IN('microsoft_teams','zoom') OR coalesce(_payload->>'provider_meeting_id','')='' OR coalesce(_payload->>'join_url','')!~'^https://' THEN RAISE EXCEPTION 'Verified provider meeting details are required'; END IF;
 SELECT coalesce(array_agg(DISTINCT value::uuid),'{}') INTO v_members FROM jsonb_array_elements_text(coalesce(_payload->'member_ids','[]'::jsonb));
 IF v_audience='members' AND (cardinality(v_members)=0 OR EXISTS(SELECT 1 FROM unnest(v_members) u LEFT JOIN public.company_members cm ON cm.company_id=_company AND cm.user_id=u WHERE cm.user_id IS NULL)) THEN RAISE EXCEPTION 'Recipients must be company members'; END IF;
 INSERT INTO public.sales_meetings(company_id,host_user_id,provider,provider_meeting_id,join_url,title,starts_at,ends_at,timezone,agenda,audience_type,team_id,member_ids)
 VALUES(_company,_host,_payload->>'provider',_payload->>'provider_meeting_id',_payload->>'join_url',_payload->>'title',(_payload->>'starts_at')::timestamptz,(_payload->>'ends_at')::timestamptz,_payload->>'timezone',coalesce(_payload->>'agenda',''),v_audience,v_team,v_members) RETURNING * INTO m;
 PERFORM public.replace_sales_meeting_recipients(m.id);
 INSERT INTO public.access_audit(company_id,actor,action,detail) VALUES(_company,_host,'sales_meeting_provider_created',jsonb_build_object('meeting_id',m.id,'provider',m.provider)::text);
 RETURN m;
END $fn$;
REVOKE ALL ON FUNCTION public.replace_sales_meeting_recipients(uuid),public.create_provider_sales_meeting(uuid,uuid,jsonb),public.create_manual_sales_meeting(uuid,jsonb),public.publish_sales_meeting(uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.replace_sales_meeting_recipients(uuid),public.create_provider_sales_meeting(uuid,uuid,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_manual_sales_meeting(uuid,jsonb),public.publish_sales_meeting(uuid) TO authenticated;
