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
- Success-rate metrics (pass, cross, long ball, dribble, tackle, duel, aerial duel, shots on target) all use one shared helper: `successful / decided attempts × 100`.

### 2. Documented event taxonomy (no double counting)

Add a documented classification block at the top of the metric engine and surface it as a short note under the Passing section:

- Pass family = `pass`, `pass_key`, `cross`, `through_ball`, `long_ball`. These are *mutually exclusive stored types*, so Total Passes is their sum and Key Pass / Cross / Through Ball / Long Ball are subsets reported independently — they are never added on top of Total Passes.
- Progressive / Forward / Final Third passes are *derived attributes* of the same pass rows (spatial filters), so they overlap with the type breakdown by design and are labelled as attributes, not additional passes.

### 3. Possession / turnover split

- Detailed tables keep Turnovers Won, Turnovers Lost and Turnover Balance (won − lost), grouped as positive vs negative in the Ball Security section.
- **Turnovers Lost is removed from every radar template** and replaced by Turnovers Won (or Possession Won where the template already carries Turnovers Won).

### 4. Position-specific positive radar sets (8 axes each)

- GK: Saves, Pass Accuracy, Long Ball Accuracy, Total Passes, Clearances, Goal Kicks, Defensive Actions, Possession Won.
- CB: Pass Accuracy, Progressive Passes, Final Third Passes, Interceptions, Clearances, Blocks, Aerial Duel Success, Possession Won.
- FB: Pass Accuracy, Progressive Passes, Final Third Passes, Crosses, Tackles, Interceptions, Duel Success, Possession Won.
- DM: Pass Accuracy, Total Passes, Progressive Passes, Forward Passes, Interceptions, Tackles, Aerial Duel Success, Possession Won.
- CM: Pass Accuracy, Progressive Passes, Forward Passes, Key Passes, Chances Created, Successful Dribbles, Defensive Actions, Turnovers Won.
- AM: Key Passes, Chances Created, Through Balls, Shots, Goals, Successful Dribbles, Pass Accuracy, Box Touches.
- Winger: Goals, Shots, Chances Created, Crosses, Successful Dribbles, Dribble Success, Box Touches, Final Third Passes.
- Striker: Goals, Shots, Shots On Target, Box Touches, Chances Created, Assists, Aerial Duel Success, Successful Dribbles.
- Generic outfield: Pass Accuracy, Progressive Passes, Final Third Passes, Shots, Chances Created, Defensive Actions, Duel Success, Turnovers Won.

No negative metric (Turnovers Lost, Unsuccessful Passes, Goals Conceded, Fouls, Own Goals) appears on any radar; goalkeeper metrics stay on the goalkeeper template only.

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

A dev-only validation pass over each player's computed metrics asserts: Total Passes = Successful + Unsuccessful; successes never exceed attempts; percentages within 0–100; per 90 only present when minutes > 0. Violations log a single grouped console warning naming the player and metric, and the affected metric renders `—` rather than a wrong number. No tagged event data is modified.

### 9. Consistency of scope

Radar, key stats, section tables, heatmap, trend and PDF export all continue to consume the single filtered + oriented scope built once by the engine; I will confirm the trend and heatmap read from that same scope after the metric changes.

## Technical notes

- `src/lib/player-analysis/core/metrics.ts` — attempts-aware percent metrics, shared success-rate helper, taxonomy documentation, turnover balance grouping.
- `src/lib/player-analysis/core/types.ts` — `MetricValue` gains `attempts` and `lowSample`.
- `src/lib/player-analysis/core/normalize.ts` — minimum-sample thresholds, `lowSample` flag on `RadarScore`.
- `src/lib/player-analysis/core/templates.ts` — new positive radar sets.
- `src/lib/player-analysis/core/validate.ts` (new) — invariant checks.
- `src/components/player-analysis/analysis-radar.tsx` — responsive sizing, label layout, richer tooltip, low-sample markers.
- `src/components/player-analysis/metric-format.ts`, `analysis-sections.tsx`, `individual-card.tsx` — mode labelling and `—` rules.
- Existing unit tests stay green; new tests cover per-90 with zero minutes, pooled percentages, no-attempt `—`, and pass-total invariance.
