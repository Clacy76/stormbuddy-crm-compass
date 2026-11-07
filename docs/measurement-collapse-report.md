# Measurement and lead collapse controls — Development Report

**A — Changes:** Added whole roof measurement folding plus independent roof map, totals, ordering, planes, linear measurements, Street View, solar layout and included structure sections. Exterior editor, saved report, structures and saved measurements fold independently. Added controls to remaining overview widgets and inspection/production/financial/documents panels.

**B — Reuse:** Existing Button, Card, report/history, measurements and lead widgets; shared CollapseSection keeps content mounted to preserve entered values.

**C — Database:** None.

**D — Integrations:** None; no measurements ordered or external configuration changed.

**E — Tests:** 42 existing measurement tests passed. Signed-in actual lead verified roof body hide/reopen, eleven section toggles, unsaved story-height preservation, and mobile roof folding. No runtime errors. Latest automatic build OK.

**F — QC:** PASS for tested collapse interactions and mobile roof header. Print visibility is provided for hidden section bodies; PDF export was not exercised.

**G — Known issues:** Controls apply to the lead workspace and measurements, not an app-wide widget conversion. Sections start expanded; folding is not saved across navigation. Existing additional-measurements outer disclosure remains unchanged. Solar/structure-specific controls depend on report data and were not tested against a new provider scan.

**H — Risks:** Presentation only; no business rules, persisted measurement values or tenant access changed.

**I — Release:** Preview only; not published.

**J — Next action:** Owner review of collapse controls on the lead page.