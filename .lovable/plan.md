# Visual Football Intelligence — "How do we lose possession?" (audit + plan)

Scope: existing Team Core product only. No multi-tenancy, no new ownership model, no changes to event taxonomy, sequence engine, orientation, Stage A–E/F2 baselines (1,916 losses / 531 raw turnover tags; MOFA 122/6), or stored data.

## A. Current state (from read-only review)

| Area | File / module | Status |
|---|---|---|
| Canonical loss definition (Defending, incl. `corner_conceded`) | `src/lib/team-defending/possession-loss.ts` via `analyseTeamTransitions` | Implemented, locked by parity tests |
| AI Analyst losses | `src/lib/ai-analyst/possession-loss.ts` | Implemented, reuses Defending path |
| Second loss module (Transitions page) | `src/lib/team-possession-loss/` + `components/team-transitions/possession-loss-panel.tsx` | Duplicate definition: own regain/"within 5 actions" logic, thirds-only bars and a table |
| Loss points | `DefensiveLossPoint` | Partial: has sequenceId/matchId/playerId/x/y/reason/outcome, but **no eventId, period, minute, video time** — so no drill-down to event or video is possible |
| Reasons | `byReason` | Implemented (turnover, offside, foul, corner, "X unsuccessful") |
| Follow-up outcome | `byOutcome` (recovered / goal conceded / defensive action only / nothing tagged) | Implemented; "Nothing tagged after" already avoids inventing recovery |
| Temporal | `trends` per match only | Missing minute timeline and half comparison |
| Maps | `components/team-defending/loss-pressure-map.tsx`, `team-transitions/transition-maps.tsx`, `analysis/heatmap/density-heatmap.tsx`, `pro-pitch.tsx`, match map registry `components/matches/maps/maps/*` | Partial: static per-chart rendering; transition maps have no click/video handlers |
| Video | `components/matches/maps/video/clip-player-provider.tsx`, `multi-match-clip-provider.tsx` | Implemented for match maps; not wired into Team Profile loss views |
| Shared filter/selection state | Map engine `layer-context.ts` (per map) | Missing for Team Profile: each panel takes its own props; no cross-chart selection |
| Readiness / uncertainty | `src/lib/analysis-readiness/*`, `metric-confidence.ts` | Partial: confidence exists, but video eligibility (`video_eligible_v1`) and order certification exist only in test-only validation code |
| Tests | `bun run test` (vitest); parity, legacy lock, dedup, Stage B/C/E, F2 synthetic suites | Implemented |

Decorative / weak elements found: thirds bar charts and the zone-risk table in the Transitions loss panel restate the same three numbers; no element is clickable.

## B. Prioritised gaps

1. **Two possession-loss definitions** (Transitions vs Defending) can show different totals for the same selection. Highest correctness risk.
2. No event-level identity on loss points → cannot open event, player, match or video.
3. No shared analytical context → filters/selection do not propagate; each chart would recalculate.
4. No temporal data on loss rows (period, minute) → timeline/half comparison impossible without extending the row output (read-only additive fields, not new logic).
5. Order/timing uncertainty is not shown: 6,704/13,262 events share minute/second; sequence-dependent views (next event, regain within 5 actions) must be labelled order-sensitive.
6. Video eligibility is not enforced in production; the visual layer must show it as disclosure, not filter silently (enforcement is a separate decision, see E).

## C. Implementation sequence

1. **Additive row fields (no rule change)** — `src/lib/team-transitions/analysis.ts`: expose `lossEventId`, `nextEventId`, `regainEventId`, `period`, `minute`, `second`, `videoSourceId`, `videoTimeSeconds`, `actionsToRegain` on `DefensiveTransitionRow` from data already used. Extend `DefensiveLossPoint` to carry them. Gate: parity + legacy-lock tests must stay identical.
2. **Single loss dataset** — new `src/lib/visual-intelligence/possession-loss-dataset.ts`: one pure function building a flat `LossRecord[]` from `analyseDefensivePossessionLoss` output plus evidence flags (`located`, `orderSensitive`, `periodKnown`, `hasVideo`). Filtering/aggregation helpers (`byZone` on 18-zone grid + thirds, `byReason`, `byPlayer`, `byMinuteBucket`, `byHalf`, `followUpFlow`) all derive from this array — no per-chart recalculation.
3. **Shared context** — `src/components/visual-intelligence/analysis-context.tsx`: React context holding records, base filters (matches, competition, friendlies toggle), and cross-filter selection `{zone?, third?, reason?, playerId?, period?, minuteRange?, outcome?}` + selected record. Selectors memoised.
4. **Linked views** (`src/components/visual-intelligence/loss/`):
   - `loss-pitch-map.tsx` — point map on existing `ProPitch`, zone grid toggle with counts/%, density layer via `density-heatmap`; clicking a zone sets selection.
   - `loss-thirds-compare.tsx` — compact three-third comparison bar (replaces duplicate bars + table).
   - `loss-reason-treemap.tsx` — treemap of reasons (failed action types nested under "unsuccessful").
   - `loss-follow-up-flow.tsx` — Sankey-style: loss → next recorded event family → regain within ≤5 actions / regain later / restart / goal conceded / no recorded follow-up. Labelled "counted in recorded actions, not seconds" and ORDER-SENSITIVE.
   - `loss-timeline.tsx` — 5-minute bucket timeline per period; half comparison only when period is recorded; unknown-period losses counted separately.
   - `loss-player-strip.tsx` — players by losses with third split.
   - `loss-event-drawer.tsx` — event detail; "Play clip" via existing `multi-match-clip-provider` only when a registered video and time exist, otherwise "No video for this event".
   - `evidence-bar.tsx` — always visible: matches included, losses, located %, period-known %, with-video %, order-tied %, small-sample warning.
5. **Mount** — Team Profile Out-of-possession/Transitions: replace `possession-loss-panel.tsx` usage in `team-transitions-view.tsx` with the new view fed by the canonical dataset; retire `team-possession-loss` module after confirming no other consumers (currently used by `team-analysis-compute.ts` and two tests — needs migration, see E).
6. **Reuse pattern for other sections** (later, one at a time): same context + record-builder per question.
   - Possession / Offensive organisation: zone-entry pitch, progression flow (Sankey), pass network.
   - Defensive organisation: regain-location map, action-type treemap, block-height distribution.
   - Transitions: loss→regain flow both directions, shot-after-regain map.
   - Set pieces: delivery-end map, outcome flow by routine.
   - Player Analysis: same views filtered by player, plus per-90 only with verified minutes.
   - Team Performance: per-match small multiples, not radar.
   No treemap/Sankey where a simple ranked bar answers the question.

## D. Acceptance criteria and verification

- Total losses on new view equals Defending page and AI Analyst for every filter combination; parity and legacy-lock tests unchanged (1,916 / 236 / 1,691 / 122; raw tags 531 shown separately).
- Selecting a zone, reason, player, period or minute range updates every view; clearing restores totals; sum of filtered parts equals filtered total.
- Unlocated losses never appear on the map but are counted in the evidence bar.
- No "regain" shown unless a recorded regain event exists; regain window shown only as action count.
- Half comparison hidden when period missing; unknown period shown as its own count.
- Order-sensitive views carry a visible caution; never stated as certain.
- Clicking a point opens event details; clip plays only with registered video; otherwise explicit message.
- Verification: new unit tests for dataset builders and conservation; existing parity/legacy suites; vitest full run; Playwright pass on Team Profile at desktop and mobile widths, clicking a zone and a point.

## E. Decisions needed

1. Transitions page currently uses a different loss definition. Approve replacing it with the Defending definition? (Its displayed numbers will change; Defending/AI Analyst numbers will not.)
2. Video eligibility: show as disclosure only (recommended for now), or exclude non-video matches from these views immediately?
3. Default match scope: same as AI Analyst (training excluded, friendlies included)?
4. Zone grid: 18 zones (6×3) or keep 15 zones used on Passing page for consistency?

## Technical notes

- Step 1 is the only touch to shared analytics and is strictly additive output fields; any baseline drift stops the work.
- No database changes, migrations, fixture or stored-data changes are needed.
- Not verified in this audit: exact internals of `team-possession-loss` regain rule vs Defending `recovered`, and whether all loss rows can reach a video time; step 1 will confirm with tests before UI work.
