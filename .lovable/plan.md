# Team Profile Review + Squad Benchmarks

## 1. What the data audit found (checked against the live database)

Tagged data today: 8,072 actions, of which **8,068 are our own team and only 4 are opponent actions**.

Reliable and useful (keep as-is):
- Passing family: 4,596 passes, 111 through balls, 42 key passes, 201 crosses, 180 long balls — all with pitch coordinates. Pass maps, zones, networks and combinations are trustworthy.
- Shooting: 201 shots + 30 goals + 3 penalties, all shots located → shot maps, xG, xG per shot are trustworthy (31 goals vs 24.4 xG, matching recorded scores).
- Defensive actions: 339 interceptions, 360 duels, 196 aerial duels, 199 clearances, 136 tackles, 28 blocks, 249 turnovers won, 464 turnovers lost — located, so defensive maps are trustworthy.
- Sequences / build-up / transitions: built from our own actions, so they stay valid.

Not measurable from the data, so currently shown as empty or near-empty panels:
- **Everything "against us"**: xG Against, Shots Faced, Save Rate, opponent shot/entry maps. There are 4 opponent actions in the whole history. Goals Against remains valid because it comes from match scores.
- **Set-piece delivery detail**: the `set_piece` and `body_part` fields are empty on all 8,072 actions, and corners/goal kicks/penalties carry no coordinates. So corner-delivery zones, first-contact and header/foot splits cannot be produced.
- **Video review**: only ~600 of 8,072 actions have a video timestamp (mostly older matches tagged without video). Clip buttons stay unavailable on those.
- Assists are only 12 rows and `chance_created` 20 rows, both without coordinates — assist-based rankings will be thin until tagging catches up.

No calculation errors were found beyond the xG issues already fixed last round.

## 2. What I suggest removing (needs your confirmation)

1. **"Set Pieces & GK" as a full page** → fold the parts that do work (corners won/conceded counts, free kicks, throw-ins, penalties, saves) into Statistics, and drop the delivery-zone/first-contact maps that can never fill.
2. **All "against us" panels** (xG Against, Shots Faced, Save Rate, opponent maps) → hide them until opponent actions are tagged, instead of showing zeros that read as real numbers.
3. **Estimated metrics** (possession share, field tilt, pressure indexes derived indirectly) → either clearly grouped under one "Estimated" block or removed. My recommendation: remove from headline cards, keep only inside the Intelligence page with the estimate label.
4. **Duplicate umbrella metrics** shown next to their own components in the same table (Defensive Actions beside tackles + interceptions + clearances) → keep one level per table.

Tell me which of the four you approve; nothing is removed without your confirmation.

## 3. Page order and structure (matches how big providers lay this out)

New order in the Team navigation:

```text
Profile → Statistics → Benchmarks (new) → Attacking → Passing → Sequences
→ Defending → Transitions → Player Analysis → Intelligence → Squad Intelligence
```

Each page follows the same three-band layout:
1. Headline numbers (raw, per match, per 90) with the match sample stated.
2. Maps and plots — the main body, as you prefer.
3. Detailed table, sortable, with data-availability notes.

Per page:
- **Profile** — identity, record, form, goals for/against, top contributors.
- **Statistics** — one full table of every measurable team statistic, grouped by family, with per-match trend sparkline per row.
- **Attacking** — shot map + xG plot, box entries, final-third entries, channel of attack.
- **Passing** — zone map, network, combinations matrix, progressive/long/cross panels.
- **Sequences** — build-up starts, progression, attack types, outcomes, spatial trends.
- **Defending** — defensive-action map, recovery zones, duel zones, defensive height.
- **Transitions** — regain-to-shot, loss-to-conceded (limited note), transition speed.
- **Intelligence** — patterns and trends only, no AI narration beyond short labels.

## 4. Squad Benchmarks (the new page — your idea, refined)

A ranking board for the squad, built only on metrics already computed by the player-analysis engine. No new football definitions.

Position groups: Goalkeepers, Centre Backs, Full Backs, Defensive/Central Midfield, Attacking Midfield/Wingers, Strikers — the same groups the existing radar templates use.

Each group shows a benchmark table:
- Rows = players in that group, sorted by a chosen metric.
- Columns = the group's metric set, each cell showing the per-90 value plus a percentile bar against the group (and against the whole squad when a group has fewer than 3 players).
- Rank badge per player, and a squad-median marker on each bar so "above/below squad level" is visible at a glance.
- Minutes filter (default: at least 90 minutes) so a 10-minute cameo cannot top a leaderboard.
- Cells with no reliable data show "Not tagged", never 0.

Metric sets per group (all existing metrics):
- Strikers: goals, shots, shots on target, shot accuracy, xG, xG per shot, box touches, assists, defensive actions.
- Attacking Midfield / Wingers: key passes, chances created, through balls, crosses, cross accuracy, dribbles, dribble success, final-third passes, assists.
- Midfield: pass accuracy, progressive passes, forward passes, final-third passes, possession won, interceptions, duel success, turnover balance.
- Full Backs: crosses, cross accuracy, progressive passes, tackles, interceptions, duel success, final-third passes.
- Centre Backs: clearances, blocks, interceptions, aerial duel success, duel success, possession won, pass accuracy, progressive passes.
- Goalkeepers: saves, goals conceded, pass accuracy, long balls, long-ball accuracy, clearances.

Extra views on the same page:
- **Scatter plot** of any two metrics for the selected group (e.g. shots per 90 vs xG per shot), with quadrant lines at the squad median — the standard scouting plot.
- **Top-5 bar chart** for the metric currently sorted.
- Same global filters as the rest of Team (season, competition, venue, date range, half).

## 5. Technical notes

- Data comes from the existing paginated `getPlayerAnalysisDataset` and `createPlayerAnalysisEngine`; percentiles reuse `normalize.ts` (`buildScales`) so a player's benchmark position and their radar score can never disagree.
- New route `src/routes/_authenticated/team.benchmarks.tsx` plus `src/components/team-benchmarks/` (board, group table, percentile bar, scatter, top-5 bar). `TeamNav` order updated.
- Counts are compared per 90 with the existing minutes guard; ratio metrics use the existing reliability/low-sample flags rather than a new rule.
- Removals in section 2 are presentation-only: no calculator, taxonomy, migration or tagged data is touched anywhere in this plan.
- Regression tests: benchmark ordering matches engine values, per-90 conversion, minutes threshold, and "Not tagged" instead of 0.
