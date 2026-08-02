# Fix: Touches in Box map (and related geometry audit) — vs KPR FC

## What is actually wrong

Confirmed by reading the code and querying this match's tagged events (242 own-team events, no opponent events, coordinates all within 0–100):

1. **The main bug — the map filters on one point but draws another.**
   The "Touches in Box" map keeps an event if its **start OR its end** is inside the box (`startsInBox(e) || endsInBox(e)`), but the drawing layer plots only the **start point**. So a cross or pass that *ends* in the box is drawn where it *began* — near the halfway line or wide outside the box. In this match 15 events start in the box while 25 end in the box, which exactly matches the stray dots in the screenshot (including the two red dots above the box).

2. **Box boundary is slightly off the drawn line.** The geometry predicate uses `x >= 83`, while the pitch drawing puts the penalty-area line at `83.5` (125.25 in the 150-wide pitch space). Events between 83 and 83.5 are counted as "in box" but render just outside the white line.

3. **The Analysis Panel disagrees with the map.** The panel's "Touches in box" counts start-point-only, while the map shows the start-or-end set, so the number next to the map does not match the dots drawn.

Everything else checked in this audit is consistent: the heatmap, arrows and shot arrows all scale x by the same 1.5 factor as the pitch; final-third (x ≥ 66.67), progressive-pass and direction predicates match the drawn pitch; only own-team events exist for this match, so no attack-direction mirroring problem.

## The fix (presentation layer only)

- **Touches in Box** becomes strictly what its name says: keep only actions whose **relevant point is inside the box**, and draw that point. Concretely: a single "touch point" per event — the end point when the event has an end point inside the box, otherwise the start point — and the map filter keeps an event only if that touch point is inside the box. No dot can then appear outside the box.
- **Align the box constant to the drawn pitch**: penalty area x ≥ 83.5, y 21–79 (unchanged), so predicates and the white lines agree exactly. Same alignment check applied to the six-yard box helper if used.
- **Make the Analysis Panel use the same predicate** as the map so the "Touches in box" figure equals the number of dots shown.
- **Legend/count consistency check** across the other box/third-based maps (Crosses, Final Third Entries, Progressive Passes, Shot maps): confirm each map draws the point its filter tests, and switch a map to end-point rendering where the filter is about where the ball arrived (crosses, final-third entries).

## What is not touched

Database, tagging, event model, analytics/intelligence engines, workspace, reports and exports stay exactly as they are. No migration; no recalculation of stored data.

## Technical notes

- `src/components/matches/maps/map-engine/pitch-geometry.ts`: correct `BOX_X` to 83.5; add a `touchPoint(e)` helper plus `touchInBox(e)`.
- `src/components/matches/maps/maps/attacking-maps.tsx`: `touches-in-box-map` uses `touchInBox` as its filter and renders a touch-point layer instead of `StartPointsLayer`.
- `src/components/matches/maps/map-engine/layers/points-layer.tsx`: add an `anchor="touch"` mode (end when present, else start) so no new layer file is needed.
- `src/components/matches/maps/center/viz-stats.ts`: "Touches in box" and shot "Inside box" rows use the shared predicates.
- Verify in the preview on this match that every dot on Touches in Box sits inside the penalty area and the panel count matches.
