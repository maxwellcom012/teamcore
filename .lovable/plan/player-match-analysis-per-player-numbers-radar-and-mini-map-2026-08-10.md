# Player Match Analysis — per-player numbers, radar and mini map

Add a **Players** panel inside Match Visualization, so opening any match lets you review each player who took part: full counting numbers (attempted / successful), a radar of his performance in that match, and a small pitch map of his own actions. The same block can then be printed into the Match Report PDF for the players you tick.

## What you get on screen

New "Players" tab in the Visualization Center (next to the maps board):

1. **Squad list** — every player with events in the match, with minutes played, position, and a compact line of headline numbers. Click a player to open his block.
2. **Numbers panel** — grouped tables, each row shows `attempted · successful · %`:
   - Passing: total passes, key passes, crosses, through balls, long balls
   - Attacking: shots, shots on target, goals, assists, chances created, dribbles, touches in box
   - Defensive: tackles, interceptions, clearances, blocks, duels, aerial duels, possession won/lost, fouls
   - Participation: minutes played, touches, involvement per 15 minutes
3. **Radar** — the exact same radar component and position-aware templates used in Player Compare, but scoped to this match. Values are normalized to the minutes he actually played, and a second faint shape shows the squad average per minute in this match as reference so a 20-minute substitute is not judged against a 90-minute starter.
4. **Mini map** — his own actions on the pitch (passes as arrows, shots, defensive actions), using the existing map pipeline and the current attacking-direction normalization, plus the time filter already active in the workspace.

Everything respects the workspace filters (half, minute range, outcome), so you can view "first half only" numbers for a player.

## Visualization quality improvements

- Sharper rendering for maps and captures (higher raster scale, crisper arrowheads and markers, consistent label sizes).
- Legends and counts aligned with the filtered event set so the numbers under a map always match what is drawn.
- Better empty-state text when a filter leaves a map with no events.

## PDF report

The Match Report builder gets a new **Player Pages** section:
- A player checklist (only players with events); ticked players are included.
- Each selected player prints a block: header (name, number, position, minutes), the numbers tables, the radar, and the mini map — rendered off-screen through the real pipeline like the existing maps, so the PDF matches the screen.
- One player per page by default, with a squad summary table before the player pages.

## Technical notes

- Numbers come from a new match-scoped stat layer built on the existing `match_events` rows (attempted/successful pairs per event type), reusing `src/lib/player-statistics` calculators where they already exist; no new database tables and no schema change.
- Radar reuses `src/components/radar/*` and `src/lib/radar` templates by projecting the match values into `RadarInput` (per-minute mode for the baseline series).
- Mini map reuses `MapStage` / `map-engine` with a player-filtered event set and the direction resolver from `orient-events.ts`.
- PDF path extends `src/lib/match-report-pdf.ts` sections and `report-capture.tsx` to also rasterize radar + player mini maps, driven from `match-report-dialog.tsx`.
- No metric is recalculated in two places: the on-screen tables and the PDF read the same computed model.
