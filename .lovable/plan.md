# Corners and goal kicks: capture locations, direction and result

## What I found in your data

The maps are not broken — the events were saved without any pitch positions, so there is nothing to draw.

For the KCB FC match:

| Action | Tagged | With a start point | With an end point | With a result |
|---|---|---|---|---|
| Corners won | 5 | 0 | 0 | none |
| Corner conceded | 1 | 0 | 0 | none |
| Goal kicks | 11 | 1 | 0 | none |
| Clearances | 45 | 45 | 0 | 45 |
| Throw-ins | 28 | 28 | 0 | partly |

Reason: in the tagging setup, Corner Won, Corner Conceded and Goal Kick are configured to ask for **no** pitch point and to allow **no** result — only a neutral value. So the counters (6 corners, 11 goal kicks) are right, while the maps stay empty and the report honestly says "Not recorded" and "—" instead of inventing numbers.

"Avg. distribution —" has the same cause: an average distribution length needs a start and an end point on the pitch, and no goal kick has an end point. "Clearances 45" has locations but no end point either, so it cannot contribute a length.

## What will change

1. **Corners (won and conceded), goal kicks and throw-ins will ask for a start point, an end point and a result** while tagging, exactly like a pass does: click where it was taken, click where the ball arrived, choose the result. Corner deliveries and goal kicks will then draw as arrows on their maps with success/failure colouring.
2. **Clearances will also ask for an end point** (result already exists), so clearance direction and average length become real numbers.
3. **The maps will explain an empty state.** When a map has matching events but none carry a location, it will say how many events exist and that no location was tagged for them, instead of showing a blank pitch.
4. **The report and stats rows stay honest.** Completion rate and average length appear as soon as events carry results and end points; until then they keep saying "Not recorded" / "—" rather than 0%.
5. **Existing history is untouched.** The already-tagged KCB corners and goal kicks keep their records; you will re-tag their positions yourself from the tagging screen, and the maps and report fill in automatically as you do.

## Technical notes

- `src/lib/matches/event-schema.ts`: for `corner_won`, `corner_conceded`, `goal_kick`, `throw_in` set `needsStart: true`, `needsEnd: true`, outcomes `successful/unsuccessful` (plus `neutral` kept for legacy rows) with `outcomeRequired: true`; `clearance` gets `needsEnd: true`.
- Matching update to the `match_event_types` rows (`needs_start`, `needs_end`, `outcome_required`) via migration, since the tagging palette reads its configuration from there; `neutral` stays classified in `outcome-classification.ts` so historical events keep their meaning ("Result not recorded").
- Set-piece and GK maps in `src/components/matches/maps/maps/set-piece-maps.tsx` already render `ArrowsLayer`/`EndPointsLayer`; add the shared empty-state note in the map container when `events.length > 0` and no event has coordinates.
- `src/components/matches/maps/center/viz-stats.ts`: keep the existing "Not recorded"/"—" fallbacks; extend the goalkeeping block so average distribution counts goal kicks and clearances that now carry end points.
- Verification: typecheck, full unit test suite (existing `viz-stats-integrity`, `team-set-pieces` tests updated for the new requirements), production build, then a live check of the KCB corners/goal-kick maps after a sample re-tag.
