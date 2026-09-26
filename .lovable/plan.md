# Defending Decision Dashboard

## Goal
Replace low-value defensive totals and dense tables with a coach-focused view that answers where the team loses the ball, why possession ends, which known players are involved, where defensive work succeeds, and how those patterns change match by match. All calculations remain own-team-only and use tagged or transparently derived data.

## What will change
- Replace **Defensive volume** and **Defensive success** with a compact defensive overview showing only decision-useful measures: ball losses, dangerous-zone losses, recovery rate after loss, regain location, and goals conceded.
- Add an interactive **Loss Pressure Map** plotting the exact tagged loss point, with filters for loss route and player. No location means no plotted point.
- Add **How possession breaks down**, using only sequence end reasons already produced by the canonical sequence engine: explicit turnover, unsuccessful action, offside, foul committed, or corner conceded. No cause will be inferred from neighbouring events.
- Add **Players losing possession** for players still present in the roster only, with total losses, loss location by third, and the tagged/derived sequence-end reason. Unknown or deleted players will not appear in player rankings, while their historical events remain in team totals.
- Add **Defensive response after loss** showing whether the next tagged outcome was a regain, defensive action only, goal conceded, or no follow-up tagged. This will reuse the existing transition engine rather than create another definition.
- Replace the match-by-match table with a **Defensive Benchmark Trend** chart. The coach can switch between ball losses, dangerous defensive-third losses, recovery after loss, recoveries, goals conceded, and tackle success. Each match is compared with the selected-scope team benchmark, with raw numbers available on demand.
- Keep and refine only high-value existing sections: recovery-location map, conceded-goal map/cause breakdown, and recovery-to-attack. Remove duplicated lane/volume widgets and the long defensive-success table.

## Accuracy rules
- Team events only; opponent events are never treated as opponent-team analysis. Opponent rows are used only for situations against us such as conceded goals.
- Use the same normalized orientation already supplied by the statistics and sequence engines, so both halves show our team attacking right and our defensive goal left.
- Plot exact tagged points. Missing coordinates, outcomes, causes, or follow-up actions are shown as unavailable, never estimated or converted to zero.
- Rates use explicit measurable denominators; matches with no measurable value are omitted from benchmark calculations rather than plotted as zero.
- Recovery and duplicate-event handling continues to use the canonical shared taxonomy.

## Responsive presentation
- Charts and pitches stay within their container on phones, tablets, and desktops.
- Controls wrap or scroll safely; text columns shrink while fixed controls remain usable.
- Detailed match/player numbers use compact mobile-safe layouts instead of forcing wide tables.

## Verification
- Add focused unit tests for own-team filtering, exact loss points, loss-reason grouping, deleted-player exclusion from rankings, dangerous-zone counts, measurable denominators, and match trends.
- Run the relevant unit suite and automatic build checks.
- Test the real authenticated Defending page at desktop and 390px mobile widths, including filters, chart switching, overflow, and actual populated data.
