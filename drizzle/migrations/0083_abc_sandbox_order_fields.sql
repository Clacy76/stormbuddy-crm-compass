ALTER TABLE public.material_orders
  ADD COLUMN supplier_delivery_service text,
  ADD COLUMN supplier_contact_name text NOT NULL DEFAULT '',
  ADD COLUMN supplier_contact_email text NOT NULL DEFAULT '',
  ADD COLUMN supplier_contact_phone text NOT NULL DEFAULT '',
  ADD CONSTRAINT material_orders_abc_delivery_service CHECK (supplier_delivery_service IS NULL OR supplier_delivery_service IN ('COM','CPU','EXP','OTR','OTG','OTW','TPC'));

CREATE OR REPLACE FUNCTION public.supplier_order_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.supplier_request_id := NULL; NEW.supplier_order_id := NULL; NEW.supplier_receipt := NULL;
    NEW.supplier_message := NULL; NEW.supplier_submitted_at := NULL; NEW.supplier_status_checked_at := NULL;
    NEW.supplier_environment := NULL; NEW.supplier_account_id := NULL; NEW.supplier_branch_id := NULL;
    NEW.supplier_state := CASE WHEN NEW.supplier <> 'QXO' THEN 'draft' ELSE NULL END;
  ELSIF NEW.supplier_request_id IS DISTINCT FROM OLD.supplier_request_id
     OR NEW.supplier_state IS DISTINCT FROM OLD.supplier_state
     OR NEW.supplier_order_id IS DISTINCT FROM OLD.supplier_order_id
     OR NEW.supplier_receipt IS DISTINCT FROM OLD.supplier_receipt
     OR NEW.supplier_message IS DISTINCT FROM OLD.supplier_message
     OR NEW.supplier_submitted_at IS DISTINCT FROM OLD.supplier_submitted_at
     OR NEW.supplier_status_checked_at IS DISTINCT FROM OLD.supplier_status_checked_at
     OR NEW.supplier_environment IS DISTINCT FROM OLD.supplier_environment
     OR NEW.supplier_account_id IS DISTINCT FROM OLD.supplier_account_id
     OR NEW.supplier_branch_id IS DISTINCT FROM OLD.supplier_branch_id THEN
    RAISE EXCEPTION 'Supplier order status is set by the server only';
  END IF;
  IF COALESCE(OLD.supplier_state, OLD.qxo_state, 'draft') IN ('submitting','confirmed','unknown')
     AND (NEW.items IS DISTINCT FROM OLD.items OR NEW.supplier IS DISTINCT FROM OLD.supplier OR NEW.job_rec_id IS DISTINCT FROM OLD.job_rec_id
       OR NEW.po IS DISTINCT FROM OLD.po OR NEW.reference IS DISTINCT FROM OLD.reference OR NEW.delivery_date IS DISTINCT FROM OLD.delivery_date
       OR NEW.delivery_time IS DISTINCT FROM OLD.delivery_time OR NEW.method IS DISTINCT FROM OLD.method OR NEW.address IS DISTINCT FROM OLD.address
       OR NEW.notes IS DISTINCT FROM OLD.notes OR NEW.supplier_delivery_service IS DISTINCT FROM OLD.supplier_delivery_service
       OR NEW.supplier_contact_name IS DISTINCT FROM OLD.supplier_contact_name OR NEW.supplier_contact_email IS DISTINCT FROM OLD.supplier_contact_email
       OR NEW.supplier_contact_phone IS DISTINCT FROM OLD.supplier_contact_phone) THEN
    RAISE EXCEPTION 'A submitted or ambiguous supplier order cannot be edited';
  END IF;
  RETURN NEW;
END $$;