# Event Ordering — Stage D Real-Data Readiness Audit

Date: 29 October 2026 · Stage: D (design and readiness audit only) · Status: awaiting explicit approval

Location: `docs/audits/` as specified in the Stage D brief. Earlier stage reports live in Files (`Event_Ordering_*`); this is the only Stage D report.

---

## 1. Executive decision

**NOT READY** for real-data evaluation. **READY WITH BLOCKERS** for a further design-only stage.

Highest-risk blockers (ranked in §13):
1. No timing certification exists. The schema has no stored video-alignment or clock-basis certification, so the candidate can only use the coarse minute/second basis on real data.
2. The legacy football rules are split across at least four separate ordering paths with different rules (§4.1). Their state cannot be expressed by the Stage C minimal model (`team|since|start`).
3. The snapshot projection drops `clock_ms`, `tagged_at`, `created_at` and `parent_event_id`. A candidate fed from snapshots cannot get clock evidence, and shot grouping by parent differs from the database read path.
4. The quick-regain rule counts positions ("≤5 actions"), and Team Transitions follows the timeline until a stopping event. Both are unbounded positional rules that cut across tie groups, so anchors must cover far more state than Stage C models.
5. Several pairing rules (recovery dedup ±5 s, shot–goal pairing ±10 s) do not check `period`. This is a legacy-definition question, not something the candidate can settle.

## 2. Scope and authorization confirmation

- Read-only inspection of source, tests, schema types and migrations only.
- No tests, candidate code or legacy code were run. The frozen fixture was not decompressed or read.
- No production code, database, RLS, caches, snapshots, reports, PDFs, fixtures, test expectations or baselines were changed.
- Only file added: this document.
- Frozen baselines restated unchanged: 1,916/531 (all 18), 236/21 (league), 1,691/429 (excluding WHITE+BLACK), 122/6 (MOFA). The fixture has 18 matches and 13,262 events and was frozen on 23 Oct 2026. Passing tests does not prove that live rows are unchanged.

## 3. Evidence inventory

| Area | Path (function) |
|---|---|
| Canonical sorter | `src/lib/sequences/sequence-ordering.ts:14-74` (`compareSequenceEvents`, `orderSequenceEvents`) |
| Sequence semantics | `src/lib/sequences/sequence-semantics.ts:18-129` (`startReasonFor`, `endReasonFor`, `isOwnSide`) |
| Reconstruction | `src/lib/sequences/sequence-reconstruction.ts:46-200` |
| Continuity | `src/lib/sequences/sequence-continuity.ts:14-70` |
| Order confidence | `src/lib/sequences/sequence-order.ts:55-156` |
| Metrics / classification | `sequence-metrics.ts:167-192`, `sequence-classification.ts:14-72` |
| Team Transitions | `src/lib/team-transitions/analysis.ts:61-635` (`analyseTeamTransitions`) |
| Defending loss | `src/lib/team-defending/possession-loss.ts:54-116`; `team-defending/analysis.ts:269-605` |
| Next-sequence regain | `src/lib/team-possession-loss/analysis.ts:32-265` |
| AI Analyst loss | `src/lib/ai-analyst/possession-loss.ts:1-37` |
| Taxonomy | `src/lib/matches/action-taxonomy.ts:43-204` |
| Shot resolution | `src/lib/matches/shot-resolution.ts:24-140` |
| Tagging possession | `src/lib/matches/possession-engine.ts:23-73` |
| Older analytics | `src/lib/analytics/metrics/_transition-helpers.ts:19-53`, `_possession-helpers.ts:9-34`, `_helpers.ts:151-160` |
| Set pieces / GK | `src/lib/team-set-pieces/analysis.ts:247-587`; `team-game-flow/analysis.ts:278-373` |
| Snapshot projection | `src/lib/match-event-snapshots.server.ts:14-99` (schema v2) |
| Candidate | `src/tests/validation/chronology/{candidate-chronology,tie-group,partial-order-analysis,serialize}.ts` |
| Tests | `src/tests/unit/legacy-compatibility-lock.test.ts`, `candidate-chronology.test.ts`, `partial-order-contract.test.ts`, `ai-analyst-parity.test.ts`, `event-ordering-impact.test.ts` |
| Schema | `src/integrations/supabase/types.ts:1983-2020` (match_events), `:2551-2567` (match_video_sources) |

**Test-count discrepancy (resolved by reading, not by running).** `legacy-compatibility-lock.test.ts` registers **23** cases: 5 standalone cases plus 1 declaration inside a loop over 18 frozen entries (lines 53-72, 107-162). There is no `it.each`. Regex calls `/version/i.test(...)` at lines 153 and 159 look like test declarations in a naive search, which likely explains the "24" in the Stage A report. The Stage A report is wrong; the tests were not changed. The other files: candidate 18, partial-order 30 (its header "17 AC" is a count of acceptance criteria, not tests).

## 4. Legacy-rule inventory (Audit A)

Key: O = depends on order · G = depends on first/last event · W = positional lookback/lookahead · S = carries state · T = needs timing · Tie = a tie can change the result · PO = can be evaluated on a partial order.

### 4.1 Ordering paths (confirmed — four distinct paths)
| Path | Order key | Notes |
|---|---|---|
| Sequence sorter | period → video_start (both present) **else-if** clock_ms (both) → minute → second → tagged_at → created_at → id | If video values are equal it falls to minute/second and never compares clock. The order is decided pair by pair, not on one basis for the dataset. Keeps the first duplicate ID. |
| Team Transitions | `(periodIdx+1)*1e6 + minute*60 + second` | No video, clock or ID tie-break; equal events keep their input order. Unknown period scores 0, so it sorts **before** first half. |
| Older analytics | inherits `ctx.pairs` order by `possession_id` | No sorter of its own. How the input is built was only partly traced (**UNKNOWN — EVIDENCE REQUIRED**). |
| Snapshot rebuild | ordered by `id` | Fields dropped: `clock_ms`, `tagged_at`, `created_at`, `parent_event_id`. |

### 4.2 Rules
| # | Rule | Status | Source | O | G | W | S | T | Tie | PO |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Tagging possession suggestion | Implemented | possession-engine.ts:23-73 | Y | – | – | Y | – | Y | conditional |
| 1 | Own-side identity | Implemented, **inconsistent**: sequences treat missing as own; Transitions treat anything not "opponent" as own | semantics:50-52; transitions:269 | – | – | – | – | – | – | Y |
| 4 | Sequence start (9 reasons + "unknown") | Implemented | semantics:59-99 | Y | Y | – | Y | – | Y | conditional |
| 4 | Save/claim proof needs the next own on-ball event | Implemented | reconstruction:147-159 | Y | Y | +1 | Y | – | Y | conditional |
| 4 | Sequence end (turnover, offside, foul, corner conceded, goal, shot/penalty, failed action) | Implemented | semantics:107-125 | Y | Y | – | Y | – | Y | conditional |
| 4 | New start inside a sequence → `restart_by_us` / `ambiguous_transition` | Implemented | reconstruction:182-189 | Y | Y | – | Y | – | Y | conditional |
| 4 | Period/match boundary closes the sequence | Implemented | reconstruction:123-129,200 | Y | Y | – | Y | period | Y | conditional |
| 11 | Gap >20 s breaks possession (video/clock only) | Implemented | continuity:14-51 | Y | Y | −1 | Y | high-res | Y | conditional |
| 11 | Receiver mismatch and gap >10 s | Implemented | continuity:60-70 | Y | Y | −1 | Y | high-res | Y | conditional |
| 11 | Sequence duration (coarse clock, only with video/clock confidence) | Implemented, limited | metrics:185-192 | Y | Y | ends | – | Y | Y | conditional |
| 4 | Sequence classification (priority-ordered types) | Implemented | classification:14-62 | Y | Y | – | – | – | Y | conditional |
| 2 | Canonical loss (turnover, unsuccessful, offside, foul, **corner_conceded**) | Implemented | transitions:69-76,451-515 | Y | last | – | Y | – | Y | conditional |
| 2 | Loss attributed to the ending event's player (no lookback) | Implemented | transitions:496-510 | Y | last | – | – | – | Y | conditional |
| 2 | Raw `turnover_lost` count | Implemented | taxonomy:98-101 | – | – | – | – | – | – | **Y** |
| 3 | Raw recovery identity | Implemented | taxonomy:84-96 | – | – | – | – | – | – | Y |
| 3 | Recovery dedup ±5 s (**no period check**) | Implemented | taxonomy:119-158 | – | – | set | Y | Y | – | Y (needs all candidates) |
| 3/5 | Defensive follow-up: scan until regain, own on-ball event or conceded goal (no window) | Implemented | transitions:461-493 | Y | Y | +∞ (same period) | Y | – | Y | **No** (current API) |
| 3 | Next-sequence regain | Implemented | possession-loss:35-50,158-190 | Y | Y | next seq | Y | – | Y | conditional |
| 3 | Quick regain = index distance ≤5 raw events | Implemented (positional proxy, not seconds) | possession-loss:32-33,150-218 | Y | Y | +5 positions | Y | – | **Y** | **No** |
| 5 | Attacking transition (regain-start sequences) | Implemented | transitions:337-380 | Y | first | scan | Y | – | Y | conditional |
| 5 | Older counter-attack (≤15 s, ≤5 passes, box) / fast attack (≤10 s) | Implemented, **different definition** | _transition-helpers:19-53 | Y | Y | ends | Y | Y | Y | conditional |
| 6 | Recovery-to-attack (types regain/transition_to_attack) | Implemented, narrower population | defending/analysis:574-605 | Y | – | – | – | – | Y | conditional |
| 7 | Defensive family counts and decided-outcome ratios | Implemented | taxonomy:43-117 | – | – | – | – | – | – | Y |
| 8 | Restarts | **Partial**: `free_kick`, `corner` and kick-off have no sequence start rule; rules differ between modules | semantics:18-124; set-pieces:247-302 | – | – | – | – | – | – | – |
| 8 | Set-piece follow-up shot within [0,10] s | Implemented (not one-to-one, no possession check) | game-flow:278-373 | – | – | time set | Y | Y | – | Y with clocks |
| 9 | General dead-ball / out-of-play state | **Not implemented** | – | | | | | | | |
| 10 | Shot–goal pairing ±10 s, one-to-one, **no period check**, grouped by `parent_event_id` | Implemented | shot-resolution:24-140 | Y | first | set | Y | Y | Y | conditional |
| 10 | Rebounds / second balls in legacy sequences | **Not implemented** (second ball exists only in Live Analysis) | live-analysis/taxonomy:15,40 | | | | | | | |
| 10 | GK save rate and related counts | Implemented | set-pieces:518-587 | – | – | – | – | – | – | Y |
| 12 | Penalties period / shoot-out exclusion | Sorted; **no exclusion found** in reconstruction — **UNKNOWN — EVIDENCE REQUIRED** per consumer | ordering:14-29 | | | | | | | |

What is needed to resolve ambiguity safely: certified within-second order (video or clock), or an evaluator that runs each rule over all admissible orders inside an anchored segment (§5).

## 5. State and anchor requirements (Audit B)

Stage C compares only `team|since|start`. The real rules carry more state (confirmed from §4):

| State item | Required by |
|---|---|
| Open sequence: id, start event, start reason, first event, member list | reconstruction, classification, metrics |
| Last own event (video end/clock) for gap and receiver checks | continuity |
| Pending save/claim awaiting proof (+1 lookahead) | reconstruction:147 |
| Pending loss rows still in an open follow-up scan (counters, recovered and goal flags) | transitions:461-493 |
| Raw-event index distance since each pending loss (≤5) | possession-loss:192-218 |
| Pending regain/attacking-transition first on-ball action | transitions:337-380 |
| Unpaired shot/goal candidates within ±10 s; unpaired recovery candidates within ±5 s (can cross periods) | shot-resolution, taxonomy |
| Set-piece deliveries with an open 10 s window | game-flow |
| Period/match key | all |

Anchor requirements for any future evaluator (design proposal):
1. **Snapshot:** a hash of every item above. Equality is exact (IDs, counters, flags), and timestamp windows are compared as sets of open candidates.
2. **Orderings:** every linear extension of the segment, up to the caps.
3. **Closed windows:** no pending save/claim, no follow-up scan still open, no loss with fewer than 5 raw positions elapsed, and no shot/recovery candidate inside its time window of the boundary.
4. **Invalidation:** any state difference means the segment grows, as in Stage C.
5. **Overflow:** the rest of the period is unresolved. Because pairing rules ignore period, a cross-period candidate can make the **next period's** paired outcomes unresolved too. Stage C does not model this. Its conservative per-period policy is **safe for the minimal model but not sufficient** for the real rules.
6. **Resume:** only at a period boundary where no cross-period pairing candidate exists, or at a verified anchor.

Synthetic example (not run): a loss L at second 30 with four events tied at second 31. Whether a regain R falls at position 5 or 6 decides whether it counts as quick. Team and start can be equal under every order while "quick" differs, so a `team|since|start` anchor would be **false** here unless the index-distance counter is part of the state.

## 6. Timing and video certification (Audit C)

Confirmed facts: `match_video_sources` has `clock_offset_ms`, `period`, `duration_ms` and `kind`. `match_events` has `video_source_id`, `video_start_ms/end_ms/offset_ms/duration_ms`, `clock_ms`, `minute`, `second`, `period`, `tagged_at`, `created_at`, `metadata`. There is **no certification, alignment approval or clock-basis table or field**. The meaning and units of `clock_ms` are **UNKNOWN — EVIDENCE REQUIRED** (no schema comment or writer contract was traced).

Proposed state model (design only):

```text
uncertified → proposed → certified → (revoked | superseded)
                  ↘ rejected
```

- Unit: one certification per (match, period, video_source_id), plus a separate one for clock basis.
- Record: certifier, time, evidence (anchor events with video time and match time, residual error), offset value, source checksum or duration, engine version.
- Invalidation: any change to source URL, duration or `clock_offset_ms`, or deleting the source, moves the certification to `superseded`. Every chronology artifact stores the certification ID and version.
- Precedence: one basis per period, chosen in the order certified video → certified clock → coarse. Video and clock are never mixed within a period. If two certified sources conflict beyond tolerance, the period is unresolved and is never settled by ID.
- Quality checks: monotonic order within each source, gaps against the period length, half-time and extra-time resets, and duplicate timestamps reported in a ledger.

Decisions required: what `clock_ms` means; the tolerance; who may certify; whether certifications are stored in the database (a migration, which needs separate approval).

## 7. Event-accounting contract (Audit D)

Layers, each with its own reconciliation check (R = input rows, U = unique IDs):

1. **Chronology:** `R = singletonRows + tieRows + unresolvedRows + duplicateExtraRows`, and `U = R − duplicateExtraRows`. `invalidTiming` is an annotation that sits on top of these categories, not a category of its own. *Stage C status:* deduplication happens per period, so a duplicate ID that appears in two periods counts once in each. That is **an open ambiguity**: the rule should be global per match.
2. **Analytical evaluation (unique IDs):** `U = evaluated + notEvaluated{unresolved_period, no_team_attribution, cap_exceeded}`.
3. **Metric inclusion, per metric:** `evaluated = included + excluded{reason}`, where reasons are named (e.g. not own side, deleted, no location).
4. **Data quality:** missing period, invalid timing, missing player and missing location are counted as annotations.
5. **Order uncertainty:** `established + orderDependent + unavailable`, counted per metric outcome, never per row.

Conflicting rows that share an ID keep the first occurrence; their content is not compared. The legacy sorter behaves the same way. A future stage must report such conflicts in a ledger. The schema's `client_event_id` could detect repeated offline uploads (**UNKNOWN — EVIDENCE REQUIRED** whether it is unique).

## 8. Metric compatibility matrix (Audit E)

| Metric | Additive | Denominator | Exact under PO | Range | Unavailable on overflow | Direct legacy comparison | Blocker |
|---|---|---|---|---|---|---|---|
| Lost possessions (canonical) | Y | – | only if sequence ends are established | min/max over joint outcomes | Y | Only at match level, by category | sequence and transition state |
| Raw `turnover_lost` | Y | – | **Y** (order-free) | not needed | N | Y | none |
| Raw recoveries (dedup) | Y | – | Y with full candidate set | – | N, unless a cross-period candidate is unresolved | Y | period-free pairing |
| Loss → recovered | Y | – | follow-up scan | joint | Y | category | unbounded scan |
| Recovery % | N | loss rows | joint ratio only | joint | Y | point only if invariant | non-additive |
| Quick regain rate | N | measurable pairs | **No** with current rule | joint | Y | no | positional proxy |
| Sequence count / duration | Y / N | – / sequences | conditional | joint | Y | category | membership, coarse clock |
| Attacking transitions & conversions | Y / N | transitions | conditional | joint | Y | category | first on-ball action |
| Older counters | Y | possessions | conditional | joint | Y | separate definition | `possession_id` input order |
| Player loss totals / rankings | Y / N | – | if attribution established | joint ranking | Y | category | attribution = last event |
| Shots / goals / xG totals | Y | – | conditional on pairing | joint | partial | Y | ±10 s pairing, period-free |
| Defensive success % | N | decided actions | Y | – | N | Y | none |
| Set-piece follow-up | Y | deliveries | Y with clocks | – | N | Y | none |
| GK save rate | N | on-target faced | depends on shot pairing | joint | partial | Y | pairing |
| PDF / report blocks | – | – | **UNKNOWN — EVIDENCE REQUIRED** | | | | `buildStatBlocks` formulas not traced |

The Stage C semantics are kept: established means invariant across all admissible orders; order-dependent outcomes are unresolved, never zero; ratios are computed jointly; no headline number is shown when any segment is unevaluated.

## 9. Comparison protocol (Audit F) — design only

- Inputs: frozen legacy output (fixture digest), candidate artifact (contract v2), certification versions, the engine commit hash, and a fingerprint per match = hash(sorted event rows with all chronology fields).
- Row-level discrepancy categories, each with its evidence requirement:
  - **D1 tie-break artifact:** legacy outcome lies inside the candidate's order-dependent set.
  - **D2 data-quality:** a row is unresolved because of missing or invalid timing or period.
  - **D3 cap:** not evaluated.
  - **D4 definition:** the metrics differ (e.g. Transitions vs older counters).
  - **D5 certification:** the basis differs.
  - **D6 unexplained:** the legacy outcome is outside the candidate range. This is a defect in either engine and must be investigated before any further claim.
- Aggregate: `legacy ∈ [min,max]` when the range is available; otherwise report "not comparable".
- Rules: the candidate is never tuned to match legacy; a difference alone is not called an improvement; outputs are written only to an isolated artifact directory; Stage A tests and the 4 baselines are rerun before and after, with no changes.

## 10. Cap and unresolved-coverage plan (Audit G)

Measurements, each with its denominator stated:
- % of rows in ties (÷ R).
- % of tie groups that are material to a boundary (÷ tie groups).
- % of segments over the cap (÷ segments).
- % of metric outcomes unresolved (÷ outcomes for that metric).
- Propagation distance (events and groups to the next anchor).
- Invalid-timing reasons (÷ U).
- Time and memory per segment and per match.
- All of the above split by competition type and timing basis.

**Proposed thresholds (require approval):** ≥90% of matches with no cap overflow; ≤5% of canonical loss outcomes unresolved; ≤10 s worst-case time per match. Known risk: 6,704/13,262 events share a minute/second slot with no video time (an earlier finding). With coarse timing only, many groups may have more than 6 members, so the cap is **not shown to suit** real data.

## 11. Security and isolation (Audit H)

Observed:
- No application imports of `src/tests/validation/**` were found.
- The candidate modules import only Node crypto, the production period-order module and each other. They have no database, network, cache or report access.
- Vitest include `src/**/*.{test,spec}.{ts,tsx}` with no exclude, so `bun run test` discovers every suite.
- The suites that use the fixture (legacy lock, AI parity, event-ordering-impact) **do not** call the candidate engine. The candidate suites are synthetic only.
- No script runs the candidate on the fixture.

Inferred risks:
- A future test could import both the fixture and the candidate and be picked up by the default glob.
- The isolation guards are regex-based.
- `tsconfig` includes validation code, which concerns types only.

Proposed guardrails:
- Move real-data evaluation into a separate config such as `vitest.evaluation.config.ts`, excluded from default runs and needing an explicit environment flag.
- Add a lint or AST rule banning `src/tests/validation` imports outside `src/tests`.
- Use separate output directories for candidate chronology, candidate analytics, legacy results and comparisons.
- Fail when the fixture and candidate modules are loaded in the same default-run test file.

## 12. Confirmed / inferred / unknown

- **Confirmed:** §3 paths; the four ordering paths; the snapshot drops fields; corner_conceded is in the canonical loss; quick regain is positional; no certification storage exists; 23/18/30 test counts; isolation facts in §11.
- **Inferred:** a `team|since|start` anchor is insufficient for the real rules; cross-period pairing can spread uncertainty across periods; the cap is likely to overflow under coarse timing.
- **UNKNOWN — EVIDENCE REQUIRED:** meaning of `clock_ms`; uniqueness of `client_event_id`; input order of older analytics; penalty shoot-out exclusion per consumer; PDF `buildStatBlocks` formulas; whether live rows still match the 23 Oct fixture.
- **Decisions for you:** should cross-period pairing stay as it is in legacy (it is kept unchanged unless approved)? Certification ownership and tolerance. Proposed thresholds. Per-match versus per-period deduplication.

## 13. Ranked blockers

1. B1: no certification model or storage. Depends on the decisions in §6, then a migration (separate approval).
2. B2: the candidate state model is too small for the real rules (§5). Depends on B4.
3. B3: the snapshot projection lacks clock and parent fields. Needs an approved design for a read path that does not change legacy snapshots.
4. B4: no evaluator for the stateful legacy rules on partial orders.
5. B5: unbounded scans and positional windows (Transitions, quick regain) block practical anchors.
6. B6: definitions differ between paths (own side, counters, restarts). These must be documented and frozen, not unified.
7. B7: cap suitability is unknown. Depends on B1–B4.
8. B8: PDF and report consumers are not fully traced.

## 14. Proposed next stage (not started)

**Stage E — design and synthetic implementation of a rule-complete partial-order evaluator**, still in test isolation:
- Extend the anchor state to everything in §5.
- Add evaluators for sequence reconstruction, follow-up and quick-regain rules that wrap the **unchanged** legacy predicates.
- Synthetic fixtures for every rule in §4.
- A global deduplication decision.
- The evaluation-config guardrails in §11.

Acceptance criteria:
1. Results equal brute force on every synthetic case.
2. A legacy-equivalence test: on fully ordered synthetic input (no ties), the evaluator reproduces legacy outputs exactly.
3. Stage A's 23 tests and the 4 baselines are unchanged.
4. No production imports.
5. No real or frozen data is used.

Prerequisites: your decisions in §12 and approval of this audit.

## 15. Still unauthorized

Running the candidate on real or frozen data; pilots; new derived fixtures; any change to production, schema, migrations, RLS, caches, snapshots, reports, PDFs, baselines or Stage A tests; wiring to the UI or AI Analyst; new fallbacks; tuning the caps; starting Stage E.
