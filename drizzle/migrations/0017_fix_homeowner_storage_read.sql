DROP POLICY IF EXISTS "homeowner reads shared field photos" ON storage.objects;
CREATE POLICY "homeowner reads shared field photos" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'field-photos' AND EXISTS (SELECT 1 FROM public.shared_items s WHERE s.path = storage.objects.name AND public.is_homeowner(s.company_id, s.lead_rec_id)));