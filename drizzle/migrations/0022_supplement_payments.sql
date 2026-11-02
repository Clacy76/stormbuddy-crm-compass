ALTER TABLE public.supplements ADD COLUMN IF NOT EXISTS paid_at timestamptz, ADD COLUMN IF NOT EXISTS payment_session_id text, ADD COLUMN IF NOT EXISTS payment_env text;
CREATE OR REPLACE FUNCTION public.supplements_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.approved_amount IS NOT NULL AND length(trim(NEW.approval_note)) = 0 THEN
    RAISE EXCEPTION 'Record how the approval was documented before entering an approved amount';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.price_cents := OLD.price_cents; NEW.order_no := OLD.order_no; NEW.company_id := OLD.company_id; NEW.created_by := OLD.created_by;
    -- Only the payment confirmation (server, service role) may mark an order paid.
    IF current_user NOT IN ('service_role','postgres','supabase_admin') THEN
      NEW.paid := OLD.paid; NEW.paid_at := OLD.paid_at; NEW.payment_session_id := OLD.payment_session_id; NEW.payment_env := OLD.payment_env;
    END IF;
  ELSE
    NEW.price_cents := 12500; NEW.paid := false; NEW.paid_at := null; NEW.payment_session_id := null; NEW.payment_env := null;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;