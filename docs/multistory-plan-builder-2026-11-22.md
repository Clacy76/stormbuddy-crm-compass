# Multi-story Plan Builder — November 22, 2026

## Delivered

- `/dashboard/plan-builder` now has an active-floor selector, Add Floor, editable floor names, elevations and story heights, a shared X/Y origin, and an optional dashed outline of the floor below.
- Story count is project-defined with no fixed product cap; browser memory and backend request/storage limits are reported if reached. Basements are not included. The later commercial-tower verification is documented in `commercial-tower-plan-builder-2026-11-22.md`.
- Walls, rooms/closed areas, openings, photo additions, underlays and trade coordination remain inside each floor's native `PlanDocument`. Only the active floor is editable. Undo snapshots the whole project.
- Repeat typical floor copies a selected floor into a requested range of new levels with fresh internal IDs and independently editable geometry. Existing floors are never overwritten.
- Scale verification compares an independently known wall length with the drawn wall on each floor. It reports matches/mismatches without silently resizing geometry.
- Adjacent floors support paired conceptual stair markers. The middle-floor controls offer both upward and downward links. Validation rejects non-adjacent, missing and duplicate links and inconsistent pairs. No structural, egress or code approval is claimed.
- Per-floor proposed enclosed area and all-floor totals are labeled separately from wall lengths and openings.
- PDF export supports the selected floor or all floors, with one labeled page per floor, actual fitted scale, per-floor/total areas, stair markers and scale-verification notes.
- Front elevation and rotatable conceptual 3D stack the same floor geometry using the editable elevations/heights. Roof, wall-thickness and interior-wall assumptions are shown.
- Stormy's validated typed intents can create/edit a named floor, add a blank story, or duplicate the preceding typical floor. Apply remains explicit and does not replace other floors.

## Compatibility and authorization

Existing tenant/lead authorization and the atomic immutable-revision save path are unchanged. Multi-floor projects are stored in revision JSON. A single default Ground Floor is serialized in the original `PlanDocument` shape, verified directly in saved data. No database migration was needed.

## Verification

- Typecheck passed; all 142 test files / 1,064 tests passed.
- Signed-in fictional sandbox (`Audit Test Roofing — not a customer`) browser workflow passed with no console/page errors:
  - Ground 12×20 = 240 sq ft; second 10×10 = 100 sq ft; third 8×12 = 96 sq ft.
  - Duplicated the third floor into levels four and five: five floors, 628 sq ft total.
  - Added a blank sixth floor and undid it without affecting the other floors.
  - Added a second-floor window without changing the ground floor.
  - Added ground↔second and second↔third paired stairs; edited a marker position.
  - Verified a 12 ft wall against 12 ft independently known length.
  - Rendered stacked elevation and conceptual 3D.
  - Saved and reopened five floors, totals and scale evidence; exported a five-page PDF. Extracted PDF text confirmed every floor label, area, total and scale note.
  - Real model-backed Stormy request `Add a sixth floor like the fifth floor` returned a valid proposal; explicit Apply created floor six, save created revision two, and reload retained six floors.
  - Saved/reopened a separate one-story 6×10 plan at 60 sq ft; saved revision retained the original non-project JSON shape.
- Fictional verification plans were removed after evidence capture. No customer plans were edited.

## Limits

Concept sketches remain rectangular/manual geometry tools, not BIM, structural design, egress review or code approval. Stacked elevation/3D use the stated hip-roof and outer-rectangle assumptions and hide interior walls in 3D. Arbitrary floor counts are supported, but very tall projects naturally require scrolling/zooming. Scale verification does not auto-correct geometry. No physical mobile-device acceptance test was performed.

## Release

Preview only. Nothing was published and no unrelated queued work was released.
