# Live Game Analysis (Match domain module)

A separate live-match workflow for the analyst on the touchline, at `/matches/$id/live-analysis`. The existing Tagging Workspace, Visualization Center, Analysis page and statistics engines stay exactly as they are — Live Game Analysis writes into the same `match_events` table (extended, not duplicated) so all existing statistics, visualization and report layers can read its data after the match.

Because this is a large module, it is delivered in three approved build steps. Each step ends with a typecheck plus the existing test suite green, and the app usable.

## Step 1 — Foundation: setup, clock, fast tagging

- New route `/matches/$id/live-analysis` plus a "Live Game Analysis" button on the match page (permission `match_analysis.tag` / `.manage`).
- Pre-match setup: pick formation (reusing the existing formation definitions) and playing style, drag our XI onto an interactive pitch, adjust during the match (substitutions read from the existing squad/participation data — no parallel lineup model).
- Match clock: Start/End 1st Half, Start/End 2nd Half, pause/resume, live elapsed time, invalid-sequence prevention. Every event automatically gets period, minute/second and clock_ms from the clock — no typing.
- Ultra-fast tagging: click player on pitch → Offensive / Defensive → phase → outcome. Compact popovers only, 1–3 clicks, no dialogs or text entry required.
- Defensive taxonomy: High Press, Mid Block, Low Block, Direct Ball, Second Ball — Direct Ball and Second Ball kept as distinct concepts with their own outcome sets.
- Offensive taxonomy: Build-Up, High Build-Up, Attacking Transition, Box Entry (right wide / right half-space / central / left half-space / left wide).
- Undo last, edit last, delete, quick note.

## Step 2 — Build-up sequences, live dashboard, halftime summary

- Build-up sequence builder: one click per player to extend the chain (GK → CB → #6 → RW → outcome), stored as an ordered chain with locations and timestamps and one of the 8 classified outcomes.
- Deterministic derivations (no AI): build-ups, success rate, progression rate, final-third entry %, box entry %, chance creation %, loss rate, breakdown zones, most common successful and unsuccessful routes, best-progressing player combinations.
- Live summary panel with the full attacking and defending counters listed in the spec, updating as events are tagged.
- Halftime Summary view: short, structured (Our Attack / Our Defence / Key Player Notes), each line generated from tagged counts and traceable to events. No generic prose, no long report.

## Step 3 — Channels, visualization, tests

- Channel model (5 lanes for us and 5 for the opponent): attacking channel analysis, defensive channel analysis, box-entry channels, with counts, percentages, chances, shots, goals and dominant channel highlighted.
- Maps registered inside the existing map engine (no second visualization engine): Build-Up Route Map, Attacking Channel Map, Defensive Channel Map, Box Entry Channel Map, Pressing Map, Second Ball Map, Direct Ball Map — each with half/full-match filters, success filters, player filter, click-event → details, and a synchronized event list. Compact tactical-map cards, not full-page.
- Tests across half timing, timestamps, offensive/defensive tagging, sequences, outcomes, channel classification, direct-ball vs second-ball separation, undo/edit/delete, halftime and channel calculations, persistence, RLS, reload recovery and invalid sequences.

## Technical notes

- Events persist to `match_events`. `event_type` gains live-analysis members (build-up, high build-up, attacking transition, box entry, high press, mid block, low block, direct ball, second ball) and tactical phase / channel / outcome detail lives in typed `metadata` plus `tags`, with `possession_id` + `sequence_index` carrying the build-up chain order. Existing readers are unaffected because they filter by event type.
- New tables only where the event model genuinely cannot carry the data: a `match_live_setup` row (formation, style, player positions, half timings) keyed to the match. Full GRANTs, RLS matching existing match tables, indexes on `match_id` and period.
- Server functions in `src/lib/matches/live-analysis.functions.ts`: create / update / delete / list live events, save tactical setup, save half timing, halftime summary data. All authenticated via the existing Supabase auth middleware and permission checks.
- Derivation logic is pure and shared (`*.shared.ts`) so UI, halftime summary, PDF/AI report and post-match statistics all consume the same numbers.
- Client-side offline-safe buffering with retry, matching the hardened save pipeline already used by the tagging workspace, so a dropped connection during a match never loses events.

## Out of scope

No changes to unrelated modules, no new analytics/statistics/visualization engines, no demo or hardcoded data — every number comes from persisted events.
