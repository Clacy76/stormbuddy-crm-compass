# Commercial tower and skyscraper Plan Builder — November 22, 2026

## Delivered

- Removed the previous 100-floor product cap from project normalization, floor creation, typical-floor duplication and Stormy's numbered-floor schema. Story numbers must still be valid safe integers; practical browser/request/storage limits are reported if reached.
- Added searchable, scrollable floor navigation with story labels, elevations and heights. Repeat typical floor supports a story range or a count.
- The active-floor Save action creates an immutable project revision while preserving every other floor's current edits. Whole-project Undo remains available.
- Typical copies remap native geometry and trade IDs. Private photo additions and reference-file underlays remain only on their source floor; plan/job associations are not cloned into another plan.
- Towers over 12 stories use simplified elevation and 3D massing. The active story retains detailed openings; floor search selects any story for full editing.
- Stormy accepts explicitly numbered floors, including floor 50 and above. Commercial towers and skyscrapers remain concept models, not structural or code-reviewed designs.

## Verification

- Typecheck and all 142 files / 1,068 tests passed.
- Focused tests cover a 50-story project, independent edits on floors 2/3/50, serialized totals, floor-50 stair adjacency, simplified tower faces, photo/underlay exclusion, numbered-floor intents and storage-limit messaging.
- Signed-in fictional sandbox browser checks, with zero final console/page errors:
  - Three-story home: duplicated stories 2–3, edited floors 2 and 3, added adjacent stair links, saved through the active-floor action, reopened at 360 sq ft, and exported a three-page PDF with correct floor labels/total.
  - Fifty-story commercial tower: duplicated stories 2–50, reached 5,000 sq ft, added story 51 and undid it without affecting the tower, searched and edited floors 2, 3 and 50, linked stairs 1↔2 and 49↔50, saved/reopened, and exported a 50-page PDF.
  - Stormy's first floor-50 front-window request correctly refused because the existing opening left no safe wall segment. A rear-window request produced a proposal, applied only to floor 50 and saved revision two.
  - Simplified 50-story elevation and rotatable conceptual 3D rendered successfully.
- PDF text extraction verified three home pages and all 50 tower pages. Page 50 reads `Floor 50 Executive Concept · story 50 · elevation 441.00 ft · height 9.00 ft`; project total is 5,000 sq ft.
- Direct saved-revision verification found 50 floors, floor-specific names/openings on floors 2/3/50, two stairs and total area 5,000.
- Fictional plans were removed after verification. No customer plans or job/photo associations were changed.

## Limits

No storage limit was reached at 50 stories. Larger projects remain subject to actual browser memory, AI request size, backend request size and database/storage quotas; save errors distinguish these from a story cap and leave edits open. Tall massing is intentionally simplified and not BIM, engineering, egress or code approval. Physical mobile-device acceptance was not performed.

## Release

Preview only; nothing was published.
