# Analysis Engine — Full Correctness Check + Gap Review

Goal: one read-only review that answers two questions, with nothing invented and no low-value additions.

1. Are the numbers correct? (calculation logic, definitions, double counting, denominators)
2. Which genuinely standard analysis tools are we missing compared with professional platforms?

No tagged event, score, setting or historical row is modified in this phase. Output is a report you can read and approve; only after that do we build anything.

## Part 1 — Correctness review (read-only)

Checked module by module, each finding backed by the real database, not by assumption:

- Shots and goals: one attempt per real shot, goals never counted twice, on/off target denominators, penalties.
- Passes: which event types count as a pass, completed vs attempted, untagged results kept out of percentages.
- Recoveries, losses, tackles, interceptions, duels: shared definitions, no same regain counted twice.
- Possession: how possession time and possession share are produced, and where the current share is an approximation rather than a measurement.
- Progression family: progressive passes/carries, final third and box entries, build-up, transitions — thresholds and pitch geometry.
- Per 90 / per match / averages: minutes source, zero-minute players, aggregate vs average behaviour.
- Player analysis and radars: cohort normalisation, low sample handling, reliability flags.
- Visualization maps: each map draws exactly the events its own filter counts.
- Half-time orientation: every calculated distance and direction respects the mirrored second half.
- xG: geometry, penalty handling, missing-attribute behaviour, confidence labels.
- Cross-module consistency: Match, Team, Player, Visualization, Reports and Data Quality must return the same value for the same question.

Each item is reported as: correct / wrong / approximation, with the real number from our own 11 competitive matches where a number is in dispute.

## Part 2 — Missing tools review

Every candidate is judged by two hard filters, and anything failing them is explicitly rejected in the report rather than proposed:

- Does it change a coaching decision?
- Can our tagged data actually support it honestly (own-team tagging, opponent actions only where tagged as against us)?

Areas reviewed for gaps, including known ones such as pressing intensity measured the standard way, expected-threat style progression value, expected assists, shot quality/zone conversion, sequence and possession-chain reporting, momentum over match time, set-piece output analysis, and per-player on-ball value. For each: standard definition, what our data supports, and what it would honestly require.

## Deliverable

A single report document with:

- A. Verified correct
- B. Wrong or misleading calculations, with the exact cause
- C. Approximations that must be labelled as approximations in the UI
- D. Missing tools worth building, prioritised P0–P2, with the data they need
- E. Deliberately rejected ideas (low coaching value or unsupported by our tagging)
- F. Recommended order of work

## Technical notes

Review covers `src/lib/analytics` (engine, 171 metrics, xG), `src/lib/team-statistics`, `src/lib/player-statistics`, `src/lib/player-analysis`, `src/lib/matches` shared taxonomy/outcome/shot-resolution layers, `src/lib/football-context`, `src/lib/pitch-orientation`, the visualization map registry, and the report/profile engines. Verification uses read-only SQL against persisted events plus the existing test suite; no migrations, no writes, no re-tagging.
