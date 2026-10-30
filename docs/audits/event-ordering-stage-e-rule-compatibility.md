# Event Ordering — Stage E Synthetic Football-Rule Compatibility

Date: 29 October 2026 · Status: **PASS within documented scope (synthetic only)** · Awaiting explicit approval. No later stage started.

## 1. Approach
Re-implementing the legacy rules would make a simplified copy. Stage D showed the real state (open sequence, save/claim look-ahead, an unbounded follow-up scan, a positional ≤5-event window) is too large for the Stage C toy model. So the candidate **reuses the unchanged legacy functions** and runs them once for every admissible total order of the Stage C v2 `orderGroups`.

**Pinning** (an adaptation inside the candidate; legacy code is untouched):
- The legacy sorter breaks ties by `tagged_at` only after period, video/clock, minute and second are equal. Each copy gets a synthetic `tagged_at` set to its rank, and `created_at` is cleared.
- Team Transitions uses a stable sort, so the copies are passed in the admissible order.
- A source search confirms that no other rule in sequences, transitions, defending or possession-loss reads `tagged_at`/`created_at`.
- Every run checks that the legacy sorter reproduced the intended order and throws if it did not.
- Events carrying `video_start_ms`/`clock_ms` are refused (`timing_basis_refused`), because their basis is not certified.

**Anchors: none claimed.** Every modelled rule can look across any number of events, and state equivalence at a boundary was not shown. The whole match is one segment, enumerated jointly under the Stage C caps (≤6 per group, ≤5,040 combinations). Above the cap the result is refused, with no numbers and no enumeration.

## 2. Legacy → candidate rule map
| Rule | Legacy source | Candidate | Order-dependent | Tested |
|---|---|---|---|---|
| Own-side filter, sequence start/end, restart_by_us, ambiguous_transition, period_end | sequence-reconstruction.ts:46-200, sequence-semantics.ts | legacy, pinned | yes | yes |
| Save/claim needs the next own on-ball action | reconstruction:147-159 | legacy | yes (+1) | yes |
| Non-boundary duel/clearance/block | semantics NON_BOUNDARY_TYPES | legacy | – | yes |
| Canonical loss incl. corner_conceded, foul_committed | transitions:69-76 | legacy | yes | yes |
| Follow-up scan until regain / own on-ball / conceded_goal, same period | transitions:461-493 | legacy | yes (unbounded) | yes (tie in window) |
| Attacking transition (regain start) | transitions:337-380 | legacy | yes | yes |
| Next-sequence regain, quick regain ≤5 index distance | team-possession-loss/analysis.ts:147-218 | legacy | yes | yes (5 vs 6) |
| Recovery dedup ±5 s | action-taxonomy.ts:138-158 | legacy run **per match+period** | no | yes |
| Shot–goal pairing ±10 s one-to-one | shot-resolution.ts:63-140 | legacy run **per match+period** | no | yes |
| Gap/receiver continuity (video/clock) | sequence-continuity.ts | **blocked**: needs certified high-resolution timing | yes | no |
| Older counter-attack helpers, set-piece follow-up, sequence classification/duration | _transition-helpers, game-flow | **not modelled** | – | no |
| Dead-ball state, rebounds, second balls | not implemented in legacy | not invented | – | – |

## 3. Files (candidate/test only)
- Added `src/tests/validation/chronology/legacy-rule-evaluator.ts`. It contains the integrity contract, period-scoped pairing, pinned legacy runs, joint enumeration, metric status and ranges, and a tolerance helper.
- Added `src/tests/unit/stage-e-rule-compatibility.test.ts` (24 tests).
- Added this report.
- No production, legacy, Stage A–C test, fixture, database, cache, report or PDF file changed.

## 4. Results (expected values hand-derived from the source rules)
- **Equivalence on F1 (fully ordered):**
  - lost 2, recovered 1, conceded 1, attacking transitions 1, next-sequence regains 1, quick regains 1, recovery rate 0.5.
  - Sequence membership `[e1,e2]` unknown→unsuccessful_action and `[e3,e4,e5]` interception→turnover_lost.
  - Defensive rows `e2` ball_recovered and `e5` goal_conceded.
  - The pinned output deep-equals the natural legacy pipeline.
- **Tie in the follow-up window:** 2 orders were evaluated. lost was established at 2. recovered was unresolved with exact range 0–1, and the ratio range was 0–0.5. Per-event status and the brute-force runs agree.
- **Invariance:** identical results after ID relabelling plus input reversal.
- **Quick regain:** distance 5 counts; distance 6 does not, though the next-sequence regain is still counted.
- **Restarts and fouls:** corner_conceded and foul_committed count as losses. A throw-in inside a possession ends it as restart_by_us, not a loss. An unfollowed save is ignored. Duel and clearance stay inside the sequence.
- **Periods:**
  - Shot–goal and recovery pairing do not cross first→second half or second half→extra time. Legacy did pair across in both fixtures.
  - Within one period, legacy pairing is unchanged.
  - Sequences never span halftime.
  - Penalty-shootout rows give exactly the legacy result; no new rule was added.
- **Integrity:**
  - An exact duplicate is accounted as kept 7 / dup 1.
  - The same ID in another half is a conflict: refused, no winner selected, accounting kept 6 / conflicting 2.
  - Distinct IDs with identical content are never merged.
- **Caps:** 36 combinations evaluated at cap 36. At cap 35 the result is refused, with every metric `unavailable` and 0 orders. A 7-member group is refused. An unknown period is refused.
- **Commands run:**
  - Focused run (Stage E, Stage A lock, AI parity, Stage B, Stage C): 104/104.
  - Full suite: 934/934 (107 files).
  - Typecheck: clean.
- **Stage A lock and baselines:** unchanged and passing: 1,916/531, 236/21, 1,691/429, 122/6. The Stage A lock has 23 tests.
- **Fixtures:** the new tests read no fixture. An isolation test checks that no application file imports `tests/validation`. Frozen-fixture suites were run only as the existing unchanged lock and parity tests; the candidate never touched them.

## 5. Timing certification (design only, nothing activated)
- **`clock_ms`:**
  - Units are milliseconds, computed as `periodStartClockMs(period) + elapsedMs` (`video-sync.ts:52`, `tagging-workspace.tsx:574,804`).
  - `elapsedMs` comes from either the video or the manual timer (`videoDriven`).
  - Basis per event, pause handling and the stoppage-time offset: **UNKNOWN — EVIDENCE REQUIRED.**
- **Future workflow:** each certification record would carry:
  - match, period and source-video ID
  - period→video mapping and offset
  - alignment evidence (marked events, frames)
  - clock basis
  - certifier, plus a second reviewer for production
  - review status and timestamps
  - invalidation if video, offset, events or engine version change
- **Tolerance:** configurable with no default. Tests use an illustrative 500 ms (499/500/501), which is **not approved**.

## 6. Coverage thresholds (proposals only, from Stage D §10)
≥90% of matches without cap overflow; ≤5% of canonical loss outcomes unresolved; ≤10 s per match. These are not approved and were not evaluated on real data. Whether the caps suit real data is unknown (Stage D: 6,704/13,262 events share a minute/second slot).

## 7. Blocked or partial, and unresolved decisions
- Continuity gap rules and durations need certified timing.
- Older analytics input order: UNKNOWN.
- Set-piece follow-up, classification and the older counter-attack definitions are not modelled.
- Joint whole-match enumeration hits the cap quickly on coarse real data; anchors would need a separate proof.
- Pinning is only valid for coarse-only input.
- Open decisions:
  - penalty-shootout inclusion in reports
  - certification ownership and tolerance
  - threshold approval
  - whether period-scoped pairing should ever become a legacy definition (currently candidate-only)

## 8. Decision
**Stage E PASS**, synthetic and within the scope above. This does not show real-match coverage, certified timing, production readiness or better analytics. Stopped and waiting for explicit approval.
