CREATE OR REPLACE FUNCTION public.storm_response_snapshot_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 NEW.gate_snapshot:=jsonb_set(NEW.gate_snapshot,'{delivery_allowed}','false'::jsonb);
 NEW.gate_snapshot:=jsonb_set(NEW.gate_snapshot,'{prerequisites_met}','false'::jsonb);
 IF NOT EXISTS(SELECT 1 FROM public.first_on_door_entitlements f WHERE f.company_id=NEW.company_id AND f.environment='live' AND f.active AND f.payment_verified AND f.valid_until>now() AND ((NEW.channel IN('email','portal') AND f.tier IN('email','sms','voice')) OR (NEW.channel='sms' AND f.tier IN('sms','voice')) OR (NEW.channel='call' AND f.tier='voice')) AND (NEW.purpose<>'appointment_coordination' OR f.tier='voice')) THEN
 NEW.gate_snapshot:=jsonb_set(NEW.gate_snapshot,'{reasons}',coalesce(NEW.gate_snapshot->'reasons','[]'::jsonb)||'"verified_purchased_tier_required"'::jsonb);
 END IF;
 RETURN NEW; END $$;
CREATE TRIGGER response_snapshot_fail_closed BEFORE INSERT ON public.storm_response_queue FOR EACH ROW EXECUTE FUNCTION public.storm_response_snapshot_guard();