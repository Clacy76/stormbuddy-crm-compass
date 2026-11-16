# CRM sidebar, theme, locale, and greeting repair — November 16, 2026

## Root cause

There is one upgraded authenticated dashboard shell, not a separate locale-specific legacy toolbar. The apparent fallback came from several shared-state and rendering defects:

- Shell labels/search/create actions were English-only while the DOM translator asynchronously mutated text. An old Spanish response could run after returning to English.
- Appearance controls did not all subscribe to the same DOM/storage/system-theme changes, so icons and settings could become stale.
- Palette-specific dark surfaces retained light `--ink-primary` values; Workbench toolbar rules relied on utility-class-name substring matching.
- Navigation groups did not open for a newly selected route; the collapse cookie was written but not read; mobile navigation did not close consistently after selection.
- The mobile portal was outside the CRM style scope. Adding that scope exposed desktop positioning/background rules that overrode the mobile drawer's fixed position and made its artwork consume layout space.
- Both dashboard greetings were hardcoded to “Good morning.”

## A — Changes

- Kept the existing upgraded sidebar and localized its stable English navigation IDs declaratively in English and Spanish. Search, breadcrumbs, create actions, active parent routes, long-label truncation, and mobile close-on-navigation use the same entries and current permissions.
- Consolidated the inventory into direct Command Center/Calendar links, five canonical groups (Sales, Field, Operations, Communications, Business), and bottom Settings & Admin. All 44 prior capabilities remain permission-gated and discoverable. Groups default collapsed, open for the active route, and persist the user's expansion choices.
- Removed duplicate Favorites and Recent sidebar sections. Pins now reorder tools within their canonical group with a filled-star indicator; empty search offers recent pages once, followed by other authorized tools.
- Added generation guards to translation restoration so stale responses cannot overwrite a newer language or React label.
- Centralized appearance subscriptions for same-tab changes, cross-tab storage, system dark mode, palette, and style. ThemeToggle, PaletteMenu, and AppearanceSettings now share that state.
- Repaired semantic sidebar foreground/hover/focus/divider/active colors, palette-dark ink, Workbench toolbar controls, and brand foregrounds without replacing Workbench artwork.
- Restored collapse-cookie initialization, active-group opening on route changes, and mobile portal theme scope.
- Scoped desktop sidebar positioning away from mobile, fixed mobile artwork stacking, kept the drawer fixed at viewport height with internal scrolling, preserved Workbench mobile texture, and added a stronger dark mobile artwork wash for readable labels.
- Added browser-local greetings: morning before 12:00, afternoon 12:00–17:59, evening from 18:00. The company name is unchanged. A scheduled boundary timer and focus/visibility refresh update the greeting.

## B — Reused components

Reused the existing TanStack dashboard shell, shadcn Sidebar/Sheet, Crm/Company/Language providers, permission functions, appearance setters/tokens, Modern and Workbench CSS, StormBuddy artwork, and phase-2 briefing rule module. No alternate toolbar or parallel navigation was introduced.

## C — Database changes

None. No migrations, records, roles, permissions, invitations, notifications, or customer data were changed.

## D — Integrations

No new integrations or paid services. Translation still uses the existing endpoint; no real translation request was required for declarative shell labels. No emails, orders, calls, purchases, or provider actions occurred.

## E — Tests run

- `bunx vitest run src/lib/greeting.test.ts src/lib/navigation.test.ts src/lib/appearance.test.ts src/lib/translate-rules.test.ts src/lib/phase2.test.ts`: **31/31 passed**.
- `oj typecheck -b --noEmit`: **passed**.
- Preview build log at 2026-11-16 20:40:16 UTC: **build OK**.
- Route-model tests verified all 44 prior navigation capabilities exactly once, the five canonical groups, owner Settings, sales-role Admin/My Team exclusion, My Pay behavior, pin deduplication, and recent-search deduplication.
- Compact browser checks passed collapsed defaults, keyboard Enter/Space expansion, pin/reload persistence, manual collapse persistence, active-route auto-open, sales preview role gating, 820px narrow sidebar fit, collapsed icon mode, and touch mobile navigation.
- Signed-in browser matrix passed Modern/Workbench × light/dark × English/Spanish, Spanish search, Command Center → Leads → Command Center, active parent navigation, reload persistence, collapsed reload persistence, and mobile close-after-navigation.
- Browser clock checks passed morning → afternoon at noon, afternoon → evening at 18:00, company-name preservation, and focus/tab-return refresh.
- Delayed-locale-response, two-tab theme synchronization, and system-dark-mode checks passed.
- Mobile drawer checks confirmed fixed position, 390 × 844 viewport fit, internal scrolling, top-aligned brand, no artwork layout gap, and visible English labels in Modern light/dark and Workbench dark.
- Final matrix reported **zero browser page errors and zero same-origin HTTP failures**. No real customer action was submitted.

## Changed files

- `src/routes/_authenticated/dashboard.tsx`
- `src/routes/_authenticated/dashboard.index.tsx`
- `src/components/app/GlobalNav.tsx`
- `src/components/app/Language.tsx`
- `src/components/app/DailyBriefing.tsx`
- `src/components/app/PaletteMenu.tsx`
- `src/components/app/AppearanceSettings.tsx`
- `src/components/site/ThemeToggle.tsx`
- `src/components/ui/sidebar.tsx`
- `src/lib/appearance.ts`
- `src/lib/navigation.ts`
- `src/lib/dashboard-navigation.ts`
- `src/lib/shell-i18n.ts`
- `src/lib/greeting.ts`
- `src/lib/use-local-greeting.ts`
- `src/lib/phase2.ts`
- `src/styles.css`
- `src/lib/navigation.test.ts`
- `src/lib/greeting.test.ts`

## F — QC

**PASS in the authenticated preview for the combinations and transitions listed above.** This is not a production-release approval.

## G — Known issues / not verified

- English and Spanish are the currently supported shell languages; both were checked. No additional language was added.
- Physical phones, other browsers, every individual CRM record page, and other signed-in role accounts were not exhaustively tested. Permissions remain supplied by the existing role/permission path; sales/rep access was not re-granted or changed.
- At 820px, the consolidated sidebar fits without internal horizontal overflow; some existing dashboard page content can still extend beyond the viewport, which was outside this navigation-only repair.
- Published `https://newlook.stormbuddy.co` was not changed or retested.

## H — Breaking risks

Low and limited to shared shell/appearance code. Mobile overrides are scoped to `data-mobile="true"`; Workbench artwork and Modern desktop markup remain. Create/search entries use the same page-permission predicate as navigation, so unavailable pages are no longer offered as quick actions.

## I — Release readiness

**Preview-ready for owner review; NOT PUBLISHED.** Database and external integrations are unchanged. Build success does not imply release approval.

## J — Next action

Review the preview's left navigation in the preferred style/theme/language, change language and return to Command Center, and open/close mobile navigation. Publish only after Curtis's explicit release approval, then repeat a production smoke check.
