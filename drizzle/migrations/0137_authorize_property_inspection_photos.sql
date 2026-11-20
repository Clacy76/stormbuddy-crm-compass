CREATE OR REPLACE FUNCTION public.can_inspection(_company uuid, _inspection text, _action text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _action IN ('view', 'edit') AND EXISTS (
    SELECT 1
    FROM public.crm_records r
    WHERE r.company_id = _company
      AND r.kind = 'health_reports'
      AND r.rec_id = _inspection
      AND public.row_allowed(_company, 'health_reports', _action, r.owner_id, r.assignees)
  );
$$;

REVOKE ALL ON FUNCTION public.can_inspection(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_inspection(uuid, text, text) TO authenticated, service_role;

ALTER POLICY "members read field photos" ON storage.objects
USING (
  bucket_id = 'field-photos'
  AND (storage.foldername(name))[2] <> 'inspections'
  AND public.has_perm(((storage.foldername(name))[1])::uuid, 'leads', 'view')
);

ALTER POLICY "lead editors upload field photos" ON storage.objects
WITH CHECK (
  bucket_id = 'field-photos'
  AND (storage.foldername(name))[2] <> 'inspections'
  AND public.has_perm(((storage.foldername(name))[1])::uuid, 'leads', 'edit')
);

ALTER POLICY "lead editors delete field photos" ON storage.objects
USING (
  bucket_id = 'field-photos'
  AND (storage.foldername(name))[2] <> 'inspections'
  AND public.has_perm(((storage.foldername(name))[1])::uuid, 'leads', 'edit')
);

CREATE POLICY "inspection viewers read photos" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'field-photos'
  AND (storage.foldername(name))[2] = 'inspections'
  AND public.can_inspection(((storage.foldername(name))[1])::uuid, (storage.foldername(name))[3], 'view')
);

CREATE POLICY "inspection editors upload photos" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'field-photos'
  AND (storage.foldername(name))[2] = 'inspections'
  AND storage.extension(name) = 'jpg'
  AND metadata->>'mimetype' = 'image/jpeg'
  AND public.can_inspection(((storage.foldername(name))[1])::uuid, (storage.foldername(name))[3], 'edit')
);

CREATE POLICY "inspection editors delete photos" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'field-photos'
  AND (storage.foldername(name))[2] = 'inspections'
  AND public.can_inspection(((storage.foldername(name))[1])::uuid, (storage.foldername(name))[3], 'edit')
);