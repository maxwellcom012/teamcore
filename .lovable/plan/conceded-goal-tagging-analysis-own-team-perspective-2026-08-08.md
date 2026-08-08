# Conceded Goal — tagging + analysis (own-team perspective)

## The idea

We never analyse the opponent as a team. So a conceded goal is not tagged as "their attack" — it is tagged as **our defensive failure**: where we lost control, how the danger arrived, which of our players were in the moment, and where the ball entered our goal.

One new event verb: **Conceded Goal**. It lives in the Defensive category, is stored on the opponent side (so the score keeps auto-syncing), and opens a short guided form instead of the normal player picker.

## What the tagger fills in (quick form)

Two pitch taps + four choices:

1. **Origin point** — where the danger started for us (our turnover spot, their restart, etc.).
2. **Shot point** — where the finish came from (this is what the map plots).
3. **How it started** (single choice):
   - Build-up against us (they progressed through us)
   - Our turnover / lost ball
   - Counter after our attack broke down
   - Set piece against us (corner / free kick / throw)
   - Penalty
   - Individual error
4. **Where it broke down** — auto-derived vertical lane of the origin point (Left Wide / Left Half Space / Centre / Right Half Space / Right Wide), editable.
5. **Our players involved** (all optional, soft attribution): player who lost the ball, last defender, goalkeeper.
6. **Notes** (optional free text).

Soft attribution means these names appear in reports as "involved in the concession" — they do **not** add negative numbers to a player's own statistics or radar.

## New analysis output

All three views read the same conceded-goal data:

- **Conceded Goals Map** — framed on our defensive half; a marker at each shot point, a thin arrow back to the origin point, coloured by cause.
- **Concession Causes** — breakdown of the causes (turnover / set piece / counter / build-up / error / penalty) with counts and share, per match and across matches.
- **Defensive Channel of Concession** — the five vertical lanes shaded by how many goals arrived through each, so a repeated weak side is obvious.

These appear in the Match Visualization list, in the Analysis tactical summary (a "Why we conceded" section), and are selectable in the PDF match report like every other map.

## Technical notes

- **Database:** add `conceded_goal` to the `match_event_type` enum. Structured context is stored in the existing `metadata` jsonb (`cause`, `channel`, `origin`, `lost_by`, `last_defender`, `goalkeeper`) plus `x_start/y_start` = origin, `x_end/y_end` = shot point, `side = 'opponent'`, `outcome = 'neutral'`. No new tables, no RLS changes.
- **Score sync:** extend `recompute_match_score` so `conceded_goal` counts one for the opponent, keeping the existing ±10s de-duplication against `goal`/`penalty` rows so a goal is never double counted.
- **Event schema:** new `EventDef` in `src/lib/matches/event-schema.ts` with `needsPlayer: false` (our players are optional context, so the standard actor step is skipped) and a dedicated branch in `event-details-form.tsx` for the cause/channel/involvement fields. `tagging-workspace.tsx` must force `side: 'opponent'` for this verb instead of deriving it from squad membership.
- **Glyph:** plain ring with a slash in `event-icons.ts` / `event-colors.ts`, red family, distinct from our own `goal` ring.
- **Maps:** three map definitions under `src/components/matches/maps/maps/`, each with per-item `match` predicates on legend chips (so counts are per-cause, not the total), registered like the existing tactical channel maps and exposed to the report capture pipeline.
- **Engines:** a small derivation in the analytics layer producing `goals_conceded_by_cause`, `goals_conceded_by_channel`, and `concession_origin_zone`, consumed by the tactical report summary. Existing metrics are untouched.
- **Tests:** unit coverage for the cause/channel derivation and for score recomputation with `conceded_goal` present alongside a same-second `goal` row.
