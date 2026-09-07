# Phase 7.3 — Sequence Workspace UI (Read-Only Consumption of the Engine)

## Goal
Surface the Phase 7.2 Sequence Engine in the app as an analyst-facing sequence workspace, without changing any calculations, tagging, or stored data. The engine (`src/lib/sequences/`) is complete and verified; this phase only builds the consumption layer.

## Scope

### 1. Sequence Workspace page (new route)
- New route: `/matches/$matchId/sequences` — read-only.
- Loads the match's events once, runs `reconstructSequences()` in-memory (pure engine, no writes, no caching tables).
- Match selector + period filter (1st half / 2nd half / extra periods).

### 2. Sequence list (primary panel)
- Virtualized list of all reconstructed sequences for the match, ordered by time.
- Each row shows: period, start clock, sequence type (with `unclassified` shown honestly), outcome badge, event count, passes, final-third/box entry icons, shot/goal markers, confidence indicator, and video-availability icon.
- Unknown-start sequences appear in their own "Partial possessions" bucket (per the approved decision) — collapsible section, clearly labeled, never mixed into start-based comparisons.

### 3. Filters (using existing `SequenceFilter` / `filterSequences`)
- Sequence type, outcome, confidence, video available, has shot / has goal, final-third entry, box entry, min events, player involved.
- Filter counts update live; no filter invents or hides data silently.

### 4. Sequence detail panel
- Selected sequence: event chain timeline (type, player, minute/second, outcome), start/end reason (including `restart_by_us` + ambiguous-transition labeling), spatial summary (start zone → end zone, thirds entered), players involved.
- Pitch map: event chain drawn with the existing map/pitch components (thin arrows, professional glyphs), orientation-corrected.
- Video: if the sequence has complete timing, a Play button opens the existing ClipPlayer overlay at the sequence window using the existing video resolver — no second timing system.
- Add to Playlist: push sequence events into the existing playlist infrastructure.

### 5. Summary strip (using existing `summarizeSequences`)
- Totals: sequences, partial possessions, by-type counts, by-outcome counts, shot/goal totals, spatial/timing completeness.
- "Not enough timing data" style honest messaging wherever metrics are unavailable.

### 6. Navigation integration
- Add "Sequences" entry to the existing match navigation tabs next to Visualization / Data Quality.

## Explicit non-goals
- No changes to `src/lib/sequences/` logic except bug fixes discovered during wiring.
- No changes to Match Visualization, Tagging Workspace, taxonomy, database schema, or any stored event.
- No opponent analysis, no new metrics, no timing-based metrics (tempo/fast-attack) surfaced as numbers — they stay "unavailable" where data is insufficient.
- No persisted sequence table in this phase (engine runs at read time; caching only later if performance requires).

## Technical details
- Route: `src/routes/_authenticated/matches/$matchId/sequences.tsx` (or matching existing route convention under `src/routes`).
- Components under `src/components/matches/sequences/`: `sequence-list.tsx`, `sequence-filters.tsx`, `sequence-detail.tsx`, `sequence-summary-strip.tsx`, `sequence-pitch-map.tsx` (reusing existing pitch + event renderer).
- Data loading: existing match-events server function / loader pattern; engine invoked in a `useMemo` over loaded events.
- Head metadata: unique title/description per project head rules.
- Tests: extend `sequence-engine.test.ts` only if wiring reveals engine bugs; add component-level smoke test for the route if the project has a matching pattern.
- Verification: full Vitest suite, `tsgo --noEmit`, production build; browser check of the new page with a real match.

## Success criteria
- Analyst can open any match, browse all sequences, filter, inspect any sequence on the pitch, play its video when available, and add it to a playlist.
- Partial possessions are visible and separate; nothing is hidden or fabricated.
- All existing tests and build remain green.
