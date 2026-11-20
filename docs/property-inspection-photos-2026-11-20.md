# Property Inspection photos — November 20, 2026

## Delivered

- The existing `/dashboard/health-reports` route remains unchanged, but its visible name is **Property Inspection** across CRM navigation, headings, linked lead/job workflows, permissions, Stormy wording and guide source.
- Existing `health_reports` records, IDs, routes and embedded `photos` remain compatible. No record migration or renaming was required.
- **Take Photo** uses the existing Capacitor camera integration with rear-camera direction on native platforms. Supported mobile browsers receive `capture="environment"`; desktop/file fallback remains available.
- **Upload Photos** accepts one or more PNG, JPEG or WebP files up to 15 MB each. Photos are converted to bounded JPEGs before upload.
- The first photo saves the draft inspection before upload. New attachments use `field-photos/<company>/inspections/<inspection-id>/<photo-id>.jpg`, keeping the exact company and inspection identity.
- Inspectors can preview and remove attachments, reopen draft/existing inspections after reload, and include legacy plus stored photos in Print/Download PDF output.
- Camera cancellation, denied native permission handling, unsupported files, failed uploads and phone-sized layouts have visible non-destructive handling.

## Authorization

Migration `0137_authorize_property_inspection_photos` is applied to the shared Lovable Database.

- `can_inspection` checks the exact `health_reports` row through the existing `row_allowed` record scope.
- Dedicated storage policies allow view/upload/delete only with inspection view/edit permission.
- Broader lead-photo policies explicitly exclude the `inspections` namespace, so lead access does not bypass inspection-level record scope.
- The bucket remains private; no public URLs were created.

## Verification actually run

- Full suite: **138 files / 1,048 tests passed**. Focused photo, mobile and workflow tests: **18 passed**.
- Current build log: **build OK** after the final source fixes; `git diff --check` clean.
- Signed-in fictional sandbox browser flow passed: actual Sales → Property Inspection navigation; unchanged route; new draft; Upload Photos; Take Photo file chooser with rear-camera attribute; automatic draft save; reload/reopen; previews; unsupported-file rejection; aborted network upload with no phantom attachment; persistent removal; existing inspection save/reopen; cancellation feedback; 390px layout with no horizontal overflow; zero page errors.
- Browser testing found and fixed two real issues: stale save state caused a duplicate draft insert on the first attachment, and cancellation listeners initially attached before draft file inputs existed. The complete flow was rerun after both fixes.
- Generated PDF was parsed: correct **Property Inspection** title and property, two pages, both test photos embedded.
- All fictional inspection records and files were deleted through authorized APIs. Verification queries returned zero remaining test inspections/files and zero unused temporary company shells.

## Limitations and release state

- A physical iOS/Android camera capture and operating-system denial prompt were **not** device-tested. Native rear-camera direction and existing denied/cancelled handling are implemented; browser fallback and simulated cancellation/failure paths were verified.
- Guide generator wording was updated; this scoped change did not generate a new seven-PDF documentation bundle.
- Preview: `https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/health-reports`
- Existing live domain: `https://newlook.stormbuddy.co`. Releasing this UI requires publishing the preview through the existing deployment pathway with separate owner authorization. **Not published** in this task; no emails, orders, charges or provider writes occurred.
