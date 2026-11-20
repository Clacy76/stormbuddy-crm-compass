CREATE OR REPLACE FUNCTION public.save_my_profile_settings(
  _display_name text,
  _phone text,
  _contact_email text,
  _street_address text,
  _address_unit text,
  _city text,
  _state text,
  _postal_code text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.profiles
  SET display_name = _display_name
  WHERE id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  INSERT INTO public.user_contact_details (
    user_id, phone, contact_email, street_address, address_unit,
    city, state, postal_code, updated_at
  ) VALUES (
    auth.uid(), _phone, _contact_email, _street_address, _address_unit,
    _city, _state, _postal_code, now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    phone = EXCLUDED.phone,
    contact_email = EXCLUDED.contact_email,
    street_address = EXCLUDED.street_address,
    address_unit = EXCLUDED.address_unit,
    city = EXCLUDED.city,
    state = EXCLUDED.state,
    postal_code = EXCLUDED.postal_code,
    updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.save_my_profile_settings(text, text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_my_profile_settings(text, text, text, text, text, text, text, text) TO authenticated, service_role;