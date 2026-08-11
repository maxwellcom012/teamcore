# Live Game Analysis (separate live-match domain)

A real-time tactical observation module for the analyst during matches, at `/matches/$id/live-analysis`. It is a **completely separate data domain**: it references a match, its squad and players for context only, and never writes to or mutates `match_events`, tagging data, player statistics, team statistics, profiles, analytics or visualization data.

Delivered in three build steps. Each ends with typecheck plus the existing test suite green.

## Data domain (own tables, linked only by match_id)

- `match_live_analysis` — one row per match: status, playing style, current period, created/updated by.
- `match_live_setup` — formation, tactical approach, per-player pitch positions, substitution changes.
- `match_live_half_timings` — start/end/pause/resume records per half, source of truth for the live clock.
- `match_live_events` — every live event: phase (offensive/defensive), event type, tactical outcome, own independent `x`/`y` location (never inferred from the player's setup position), period, `clock_ms`, minute/second, player_id (optional), opponent info, channel, note, `client_event_id` for idempotency.
- `match_live_sequences` + `match_live_sequence_steps` — one build-up sequence with ordered steps; each step keeps `player_id`, `clock_ms`, `x`/`y`, `sequence_index`. Steps can be added, removed and edited; the sequence carries the final classified outcome.

All tables: GRANTs, RLS mirroring the existing match tables, `match_id` foreign keys and indexes on `(match_id, period)`.

## Step 1 — Foundation: setup, clock, fast tagging (next to build)

1. Migration creating the five/six Live Analysis tables above with grants, RLS, indexes, and a unique index on `(match_id, client_event_id)` for duplicate-proof syncing.
2. Route `/matches/$id/live-analysis` plus a "Live Game Analysis" entry point on the match page, gated on `match_analysis.tag` / `.manage`.
3. Pre-match setup: formation (reusing existing formation definitions), playing style, interactive pitch with our XI positioned by the analyst, in-match lineup/substitution changes — saved to `match_live_setup`, with no change to squad or participation records.
4. Live clock: Start/End 1st Half, Start/End 2nd Half, pause/resume, invalid-sequence prevention (no 2nd half before 1st half ends), persisted to `match_live_half_timings`. Every event takes its period, minute/second and `clock_ms` from this clock automatically.
5. Ultra-fast tagging: click pitch location and/or player → Offensive / Defensive → phase → outcome, in 1–3 clicks, compact popovers only, no forms and no typing. The clicked pitch point is the event location; the player is a separate optional attribute.
6. Taxonomy in place: Offensive (Build-Up, High Build-Up, Attacking Transition, Box Entry by channel) and Defensive (High Press, Mid Block, Low Block, Direct Ball, Second Ball — Direct Ball and Second Ball kept distinct).
7. Defensive outcomes are tactical consequences, not success/failure: Regain, Forced turnover, Forced long ball, Forced backward pass, Blocked progression, Opponent escaped, Opponent progression, Opponent final-third entry, Opponent box entry, Chance, Shot, Goal.
8. Server functions in `src/lib/matches/live-analysis.functions.ts`: create / update / delete / list live events, save tactical setup, save half timing — all authenticated with permission checks and validation.
9. Offline-safe buffering: events queue locally with a `client_event_id`, retry with backoff on reconnect, and the unique index guarantees no loss and no duplicates.
10. Undo last, edit last, delete, quick note.

## Step 2 — Build-up sequences, live dashboard, halftime summary

- Sequence builder: one click per player extends the chain (GK → CB → #6 → RW → outcome), each step storing its own location and clock; add/remove/edit steps; 8 classified outcomes.
- Deterministic derivations (no AI): build-up count, success and progression rate, final-third entry %, box entry %, chance creation %, loss rate, breakdown zones, most common successful and unsuccessful routes, best-progressing player combinations.
- Live summary panel with the full attacking and defending counters, updating as events are tagged.
- Halftime Summary: short structured output (Our Attack / Our Defence / Key Player Notes), every line traceable to tagged live data.

## Step 3 — Channels, visualization, tests

- Channel model, 5 lanes per side: our attacks and box entries (entries, chances, shots, goals per channel) and opponent entries against us (entries, chances, shots, goals per channel), with dominant channel highlighted.
- Maps rendered with the existing map engine components (no second visualization engine), reading only Live Analysis data: Build-Up Route, Attacking Channel, Defensive Channel, Box Entry Channel, Pressing, Second Ball, Direct Ball — each with half/full-match filters, outcome filters, player filter, click-event → details and a synchronized event list. Compact tactical cards, not full-page.
- Tests: half timing and invalid sequences, timestamps, offensive and defensive tagging, sequences and step editing, tactical outcomes, channel classification, direct-ball vs second-ball separation, undo/edit/delete, halftime and channel calculations, persistence, RLS, reload recovery, offline replay with no duplicates.

## Out of scope

No writes to existing match events or statistics tables, no new analytics/statistics/visualization engines, no changes to unrelated modules, no demo or hardcoded data.
