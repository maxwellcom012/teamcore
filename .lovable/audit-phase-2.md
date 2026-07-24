# Phase 2 — Mock / Hardcoded Data Hunt

Scope: automated + manual sweep across `src/**/*.{ts,tsx}` for fake data,
hardcoded fixtures, unimplemented stubs, and "coming soon" surfaces that
users could reach.

## Method

1. `rg` for: `mock`, `dummy`, `hardcoded`, `lorem`, `faker`, `TODO`,
   `FIXME`, `Math.random()`, `sample data`, `demo`, `example`,
   `not implemented`, `coming soon`, and inline literal arrays feeding UI.
2. Manual review of each hit to classify as **real runtime** vs **fake**.

## Result — clean

**No mock data or stub UI is reachable by end users.**

Every match for `new Date().toISOString()` is a legitimate runtime
timestamp (audit stamps, `deleted_at`, `submission_date` defaults,
export filenames). Every `Math.random()` call is legitimate:

| File | Use | Verdict |
|---|---|---|
| `src/lib/workspace/core/workspace-engine.ts:71` | session id suffix | ✅ real |
| `src/lib/offline/db.ts:152` | local outbox id when `crypto.randomUUID` missing | ✅ real |
| `src/components/ui/sidebar.tsx:643` | skeleton width randomization (shadcn) | ✅ cosmetic |

All `sample_*` symbols are real (audience previews, statistical sample
sizes, wellness confidence bands) — not fake data.

## Findings

### F2-1 — Dead code: `PagePlaceholder` (Info)

`src/components/layout/page-placeholder.tsx` renders a "Coming soon"
scaffold but is **not imported anywhere**. Every module in the sidebar
resolves to a real route. Recommendation: delete the component in the
fix phase to eliminate the risk of a future regression exposing a
"Coming soon" screen.

### F2-2 — Export button labelled "coming soon" (Low)

`src/components/matches/maps/map-engine/map-toolbar.tsx:30` shows a
tooltip `"Export as PNG/PDF — coming soon"`. The button next to it is
disabled, so users cannot trigger a broken path — but the copy signals
an unfinished feature inside an otherwise production module. Options
for the fix phase:

- Implement PNG export via `html-to-image` on the pitch SVG, **or**
- Hide the button entirely until the feature ships.

### F2-3 — Placeholder VAPID subject fallback (Info, benign)

`src/lib/webpush.ts:11` defines `PLACEHOLDER_SUBJECT =
"mailto:notifications@example.com"` and **rejects** any subject
matching `example.(com|org|net)` at runtime (lines 19, 25). The
placeholder is a safety net, not a real recipient — the real subject
comes from the `VAPID_SUBJECT` secret (present). No action needed.

## What was verified as real (spot-checks)

- Dashboard widgets: all payloads come from `dashboardEngine.run()` →
  `AnalysisWorkspace` → live server functions. No inline arrays.
- Player Dashboard, Wellness/sRPE cards: driven by `useSuspenseQuery`
  over `wellness.functions.ts` / `srpe.functions.ts` server functions.
- Match Analysis Visualization: fixed in the previous turn
  (`sideEffects` in `package.json`) — plugin registrations now survive
  production tree-shaking.
- Analytics/Intelligence/Coach-insights/Profile/Report/Template
  registries: all populated by real plugin modules under
  `src/lib/**/{metrics,rules,profiles,sections,templates}/`.

## Handoff to Phase 3

Phase 2 uncovered no functional mocks. Proceed to **Phase 3 — Database
Audit** (RLS, GRANTs, security-definer functions, referential integrity
across the 40 public tables) and carry these two cleanups into the
final fix phase:

- Delete `src/components/layout/page-placeholder.tsx`.
- Resolve the map-toolbar "coming soon" tooltip (implement or hide).
