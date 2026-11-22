# Multi-story Plan Builder

## What you will get
- A floor selector for arbitrary project story counts, with Add Floor, editable names, floor heights/elevations, and an optional reference outline of the floor below.
- Independent rooms, walls, openings, additions, photos, and trade layers on each floor, sharing the same drawing origin, plus typical-floor duplication with an explicit source and floor-range preview.
- Whole-project Undo and immutable revisions, so switching floors or editing one floor never discards another.
- Conceptual stair links between adjacent floors with paired markers, editable position/direction, and validation for missing partners or duplicate links. These are coordination symbols only, not structural or code approval.
- Per-floor and total enclosed proposed area, floor-aware PDF export, and stacked conceptual front elevation/3D views.
- Stormy commands for creating and editing explicitly numbered floors without overwriting other floors; unsupported requests remain explicit.

## Implementation
- Add a pure multi-floor model around the existing `PlanDocument`: old one-story revisions normalize to Ground Floor unchanged; multi-story revisions store isolated floor documents plus stair links in the existing revision JSON, requiring no schema change.
- Reuse the current canvas, inspectors, photo/trade panels, authorization, immutable save RPC, and revision history. Commit active-floor edits into whole-project history and keep inactive-floor data untouched.
- Extend existing view/PDF functions for selected-floor or all-floor export and stacked elevations. Keep roof/height assumptions visible and conceptual.
- Extend Stormy's typed intent with target-floor/add-floor operations. Deterministically create a blank upper floor or apply current supported edits only to the requested floor; never infer destructive whole-plan replacement.
- Add typical-floor duplication as an explicit, reviewed project operation with collision-safe IDs, independent copied geometry, and no shared mutable floor state. Verify drawing scale from known wall dimensions before scaled PDF export.
- Add focused tests for migration compatibility, floor isolation, totals, stair pairing/validation, Stormy floor targeting, undo snapshots, stacked views, and PDF output.

## Verification and release
- Run focused tests, full tests, typecheck, and build; inspect build logs.
- In signed-in preview, use only the fictional sandbox to build a three-story plan, edit every floor, add stair links, undo, save/reopen, export PDF, and reopen an existing one-story fixture. Also verify a taller arbitrary-story project, typical-floor duplication independence, and exact known-dimension scale. Clean up test data afterward.
- Commit the scoped change and update evidence/roadmap. Preview only; no publication, external provider actions, emails, orders, charges, or unrelated changes.

## Limits
- Story count is limited only by validated document-size/performance bounds, not a three-floor product cap; basements remain unsupported in this release.
- Stairs are conceptual paired markers, not engineered stair geometry.
- Stacked elevation/3D uses bounding outlines and the existing hip-roof assumptions; it is not a structural model or code review.
