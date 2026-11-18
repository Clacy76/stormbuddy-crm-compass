# Website-ready authentic CRM captures — November 18, 2026

## Deliverables

- `/mnt/documents/stormbuddy-website-captures.zip` — complete integrity-checked handoff archive.
- `/mnt/documents/stormbuddy-website-captures/webp/` — four website-optimized WebP captures.
- `/mnt/documents/stormbuddy-website-captures/source-png/` — four lossless original PNG captures.
- `/mnt/documents/stormbuddy-website-captures/manifest.json` — exact dimensions, hashes, source commit, capture state, attribution and usage restrictions.
- `/mnt/documents/stormbuddy-website-captures/README.md` — website import steps and display limits.

The four capture pairs are:

| Asset | Dimensions | Purpose |
| --- | --- | --- |
| `storm-intelligence-workbench-map` | 1288 × 1004 | Homepage Workbench Satellite + labels map with fictional CRM house pins, layers, radar timeline and attribution |
| `storm-intelligence-workbench-screen` | 1920 × 1100 | Full Storm Intelligence & Canvassing screen with fictional lead markers and source notices |
| `command-center-modern` | 1920 × 1100 | Modern Command Center for Explore the Platform |
| `command-center-workbench` | 1920 × 1100 | Matched Workbench Command Center for Explore the Platform |

## Capture provenance

- Actual authenticated CRM React screens in local preview, not mockups or regenerated artwork.
- Source commit: `1844d79cfb9f844695d3f3ff125c5cde31bcdab6`.
- Authorized isolated sandbox: **Audit Test Roofing — not a customer**.
- CRM people, properties, leads, totals and activity are fictional sandbox seed data; no production customer or contractor records were used.
- Map: Workbench, Satellite + labels, 11 CRM house-pin DOM elements, 61 loaded image tiles, layer menu open, past-radar timeline visible.
- Radar frame: `2026-11-18 21:10 UTC`, explicitly labeled past precipitation radar from RainViewer.
- Visible attribution: Leaflet; Radar © RainViewer; Imagery © Esri, Maxar, Earthstar; NOAA SPC/NWS/MRMS source labeling.

## Development Report (A–J)

**A. Changes:** Captured and exported the real Workbench storm map and matched Modern/Workbench Command Centers. Added optimized WebP copies, original PNGs, hashes, provenance, usage restrictions, a ZIP and a Files collection. No CRM application code changed.

**B. Reused components:** Used the existing authenticated `/dashboard` and `/dashboard/storm` screens, real `StormMap`/Leaflet layers, CRM seed leads, existing appearance themes and the existing authorized fictional sandbox. No duplicate map or dashboard was built.

**C. Database changes:** None. No CRM records were created, edited or deleted for this task.

**D. Integrations:** Captured the existing RainViewer, Esri and NOAA map presentations only. No new provider, credential, paid service or external connection was added.

**E. Tests run:** Final Playwright capture at 1920 × 1100; Modern and Workbench theme assertions; fictional sandbox banner present; no horizontal overflow; map layer menu and radar timeline present; 11 CRM pin elements; no browser page errors. ZIP CRC/integrity check passed. Every final PNG and WebP was visually inspected. Unit tests were not rerun because application behavior did not change.

**F. QC:** **PASS** for capture authenticity, framing, fictional-data labeling, dashboard pairing, visible map controls and artifact integrity. **NOT VERIFIED** for final placement or appearance in the separate website project until that project imports the assets.

**G. Known issues / limits:** Captures are static and time-specific, not live weather or live customer activity. Full-screen demo labels must remain visible; map attribution and radar source time must not be cropped or covered. Radar/modeled hail/report points do not prove roof damage.

**H. Breaking risks:** None to the CRM; no application or production behavior changed. Website layout remains unverified until imported by the target project.

**I. Release readiness:** Handoff package is ready for website import. Neither project was published and no production or authentication configuration changed.

**J. Next action:** Open website project `1ce03976-e93b-433c-b1b0-65ca53b93c20`, upload the ZIP or four WebP files, and ask that project to import them through its own asset flow. Do not copy this project's `.asset.json` pointers; they are project-scoped.
