# Player Analysis — Calculation & Radar Correction

Keep the current page structure, sections and data. Fix methodology, radar metric choice, normalization safeguards and radar layout.

## What I verified in the tagged data

- Passes carry only `successful` / `unsuccessful` outcomes, so `Total = Successful + Unsuccessful` holds today — but the rule is not enforced anywhere, so a future neutral pass would silently break it.
- Some event families are outcome-incomplete: `duel` has 17 successful and 0 unsuccessful (Duel Success shows a misleading 100%), `pass_key` is always successful, `shot` has 38 neutral rows alongside 65 successful / 77 unsuccessful.
- Crosses (52/123) and long balls (55/109) do have outcomes, so their accuracies are real; the current code already returns "no data" as `null`, but there is no guard that distinguishes "0 attempts" from "attempts with no decided outcome".
- Position radar templates currently include the negative metric **Turnovers Lost** for GK, CB, FB, DM, CM and Striker.

## Changes

### 1. Aggregate-first calculations (make the existing rules explicit and safe)

- Totals stay event counts over the filtered scope; percentages stay computed from pooled successes/attempts (never an average of match percentages).
- Per 90 = `total / total minutes × 90`, using aggregate minutes only. When minutes = 0, per 90 becomes `null` and renders `—` (never 0, Infinity or NaN).
- Percent metrics get an explicit attempts count so the UI can tell apart:
  - 0 attempts → `—`
  - attempts but no decided outcome → `—` plus a "no outcome data" hint
  - decided attempts → the real percentage
- Success-rate metrics (pass, cross, long ball, dribble, tackle, duel, aerial duel) share one helper: `successful / decided attempts × 100`. Count metrics such as Shots On Target never pass through it.

### 1b. Outcome-taxonomy reliability gate (no fake 100%)

A percentage is only shown as a reliable value when the event family's outcome tagging looks complete. For every rate metric the engine records `successful`, `unsuccessful`, `neutral/untagged` and derives a reliability state:

- `reliable` — enough decided attempts and both outcome values present in the scope.
- `unreliable` — decided attempts exist but one side is entirely absent (e.g. Duel: 17 successful, 0 unsuccessful) or the untagged share is high.
- `unavailable` — no attempts at all.

`unreliable` and `unavailable` both render `—` with a hint ("outcome tagging incomplete" / "no attempts"), the event count is still shown, and the metric is excluded from radar scale building and flagged on the axis. This directly prevents Duel Success and Aerial Duel Success from reading 100% off one-sided tagging.

### 2. Pass-family taxonomy — double-count proof

Add a documented classification block in the metric engine and a short note under the Passing section:

- Pass family = `pass`, `pass_key`, `cross`, `through_ball`, `long_ball`.
- Pass Attempts are computed by **de-duplicating on the event row itself**, not by summing type buckets. Each event contributes at most one pass attempt, so if tagging ever produces a row that is both a pass and a cross/key pass/through ball/long ball (combined types, attribute flags, or linked child rows), the underlying pass is counted once.
- Key Pass / Cross / Through Ball / Long Ball remain independently reported *subsets* and are never added on top of Pass Attempts.
- Progressive / Forward / Final Third passes are *derived spatial attributes* of the same pass rows; they overlap the type breakdown by design and are labelled as attributes, not additional passes.
- A dev-only check reports if the sum of type buckets exceeds de-duplicated Pass Attempts (the signal that tagging became overlapping).

### 2b. Future-proof pass model

The engine models passes conceptually, not as a fixed identity:

- Pass Attempts (all pass-family rows, de-duplicated)
- Successful Passes
- Unsuccessful Passes
- Decided Attempts = successful + unsuccessful
- Pass Accuracy = Successful / Decided Attempts × 100

`Total = Successful + Unsuccessful` is treated as a *current property of the data*, reported by the validation pass, not an assumption. Neutral or untagged passes in future data reduce Decided Attempts and, above a threshold, mark Pass Accuracy `unreliable` instead of skewing it.

### 2c. Shots

- Total Shots = count of shot attempts (all shot rows).
- Shots On Target = count metric (goals + on-target/saved shots), never routed through the success-rate helper.
- Shot Accuracy = Shots On Target / Total Shots × 100, as its own percentage metric, subject to the same reliability gate — with 38 of 180 shot rows currently carrying a neutral outcome, it is shown only while the untagged share stays under the threshold.

### 3. Possession Won vs Turnovers Won — explicit definitions

Verified in the current engine: `possession_won` = `turnover_won` + `interception` + successful `tackle`, so **Turnovers Won is a strict subset of Possession Won**. Consequences:

- Possession Won is documented as the umbrella "ball regains" metric; Turnovers Won is documented as its turnover-only component.
- They must **never both appear on the same radar template**. Each template uses exactly one: Possession Won for defenders and holding midfielders (umbrella regains), Turnovers Won only where a template deliberately isolates turnover recoveries and does not also carry Interceptions/Tackles.
- Interceptions and Tackles are also components of Possession Won; a template pairing Possession Won with Interceptions/Tackles is documented as intentional (umbrella + component detail), and the description states the overlap so it is not read as independent evidence.
- Detailed tables keep Turnovers Won, Turnovers Lost and Turnover Balance (won − lost), grouped positive vs negative in Ball Security.
- **Turnovers Lost is removed from every radar template.**

### 4. Position-specific positive radar sets (8 axes each)

Volume-only axes (Total Passes) are removed from all templates in favour of quality, progression, creation and defensive-contribution metrics; Total Passes stays in the tables.

- GK: Saves, Pass Accuracy, Long Ball Accuracy, Forward Passes, Clearances, Goal Kicks, Defensive Actions, Possession Won.
- CB: Pass Accuracy, Progressive Passes, Final Third Passes, Interceptions, Clearances, Blocks, Aerial Duel Success, Possession Won.
- FB: Pass Accuracy, Progressive Passes, Final Third Passes, Crosses, Cross Accuracy, Tackles, Duel Success, Possession Won.
- DM: Pass Accuracy, Progressive Passes, Forward Passes, Final Third Passes, Interceptions, Tackles, Aerial Duel Success, Possession Won.
- CM: Pass Accuracy, Progressive Passes, Forward Passes, Key Passes, Chances Created, Successful Dribbles, Defensive Actions, Possession Won.
- AM: Key Passes, Chances Created, Through Balls, Shots, Goals, Successful Dribbles, Pass Accuracy, Box Touches.
- Winger: Goals, Shots, Chances Created, Crosses, Successful Dribbles, Dribble Success, Box Touches, Final Third Passes.
- Striker: Goals, Shots, Shot Accuracy, Box Touches, Chances Created, Assists, Aerial Duel Success, Successful Dribbles.
- Generic outfield: Pass Accuracy, Progressive Passes, Final Third Passes, Shots, Chances Created, Defensive Actions, Duel Success, Possession Won.

Radar principle enforced in code review: axes represent positive, meaningful qualities — effectiveness, progression, creation, defensive contribution and position-specific strengths — never raw volume for its own sake and never negative outcomes (Turnovers Lost, Unsuccessful Passes, Fouls Committed, Own Goals, Goals Conceded), which stay in the tables. Goalkeeper metrics remain on the goalkeeper template only. Where a rate metric is gated as unreliable for a player, that axis renders flagged rather than as a confident score.


### 5. Normalization guardrails

- Keep the cohort min–max 0–100 projection benchmarked against players sharing the same position template (fallback to documented reference ceilings when the cohort is too small).
- Percent metrics get a **minimum sample rule**: below a documented attempt threshold (e.g. 30 passes for Pass Accuracy, 5 attempts for cross/long-ball/dribble/duel rates) the value is excluded from cohort scale building and the axis is flagged `lowSample`.
- Low-sample axes render with a hollow point and a dashed marker, and the tooltip states "limited data".
- Compare mode already builds one shared scale for all selected players — this stays, and the shared template/scale is stated in the radar header.

### 6. Radar UI fixes

- Bigger label gutter so long labels ("Possession Won", "Aerial Duel Success") never clip; radius derived from measured container width instead of a fixed size.
- Container padding increased, chart stays centered, label font scales down on narrow viewports, two-line wrapping with proper anchoring per quadrant.
- Tooltip becomes multi-line and shows the full metric name, actual value, per-90 value and the radar score, e.g.
  ```text
  Possession Won
  Actual: 26
  Per 90: 6.1
  Radar score: 82 / 100
  ```
  Radar score never replaces the real value.

### 7. Total vs Per 90 display clarity

- Total mode: main number is the integer total, no per-90 shown next to it.
- Per 90 mode: main number is `59.75 per 90` with `239 total` as clearly-labelled secondary text.
- Percent and absolute metrics (minutes, matches) are mode-independent and marked as such.

### 8. Validation checks

A dev-only validation pass over each player's computed metrics reports: de-duplicated Pass Attempts vs the sum of pass-type buckets; Successful + Unsuccessful vs Pass Attempts (reported as a data property, not asserted); successes never exceeding attempts; percentages within 0–100; per 90 present only when minutes > 0; one-sided outcome taxonomy per rate metric. Violations log a single grouped console warning naming the player and metric, and the affected metric renders `—` rather than a wrong number. No tagged event data is modified.

### 9. Consistency of scope

Radar, key stats, section tables, heatmap, trend and PDF export all continue to consume the single filtered + oriented scope built once by the engine; I will confirm the trend and heatmap read from that same scope after the metric changes.

## Technical notes

- `src/lib/player-analysis/core/metrics.ts` — attempts-aware percent metrics, shared success-rate helper (rates only), de-duplicated pass-attempt model, Shots On Target as a count plus a separate Shot Accuracy percentage, documented Possession Won / Turnovers Won relationship, turnover balance grouping.
- `src/lib/player-analysis/core/types.ts` — `MetricValue` gains `attempts`, `decided`, `untagged` and `reliability` (`reliable | unreliable | unavailable`).
- `src/lib/player-analysis/core/normalize.ts` — minimum-sample thresholds, exclusion of unreliable rates from cohort scales, `lowSample` / `unreliable` flags on `RadarScore`.
- `src/lib/player-analysis/core/templates.ts` — new positive radar sets, no volume-only axes, no Possession Won together with Turnovers Won.
- `src/lib/player-analysis/core/validate.ts` (new) — invariant and taxonomy checks.
- `src/components/player-analysis/analysis-radar.tsx` — responsive sizing, label layout, richer tooltip, low-sample / unreliable markers.
- `src/components/player-analysis/metric-format.ts`, `analysis-sections.tsx`, `individual-card.tsx` — mode labelling, `—` rules and reliability hints.
- Existing unit tests stay green; new tests cover per-90 with zero minutes, pooled percentages, no-attempt `—`, one-sided outcome gating (duels), overlapping pass tagging counted once, and Shot Accuracy derivation.

