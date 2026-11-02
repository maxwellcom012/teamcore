# Player "Team & Video" redesign (My Stats)

## Audit of the current page
Current page is one component (`src/components/player-profile/my-team-match.tsx`, 147 lines), shown in the Team & Video tab of `src/routes/_authenticated/my-stats.tsx`.
- No match header. The match only appears as a dropdown line plus "Team · 1–0". No competition, venue or date hierarchy.
- Every statistic in `report.data.statistics` goes into one flat grid with no grouping, so it reads as a long list.
- Shot map is full width with no legend and no xG or result summary.
- Each video source (first half, second half, …) is a full-width player stacked under the others, so the two halves are not navigation.
- Event cues are an unsorted wall of outline buttons. Labels are raw types (`turnover_lost · 12:04`), there is no category, filter, selected state or period grouping, and times are video-relative with no match minute.
- Errors share one generic line. Video has no loading state, and the "no video" and "video unavailable" states look the same.

## Design
```text
┌ Match header: KCB vs Opponent  2–1  · competition · venue · date   [match ▾] ┐
├ Half tabs:  [1st half] [2nd half] [Other sources]                            ┤
│ ┌──────── Video (16:9, max ~60% width) ───────┐ ┌─ Event navigator ───────┐ │
│ │ player + "Now: Shot · 34'"  ◀ prev  next ▶  │ │ chips: All Goals Shots  │ │
│ │ −5s / +5s nudges                            │ │ Set pieces Attacking    │ │
│ └─────────────────────────────────────────────┘ │ Defensive Duels Other   │ │
│                                                 │ 12' ● Corner     ▶      │ │
│                                                 │ 34' ◆ Shot · on target  │ │
│                                                 │ (scrollable, selected   │ │
│                                                 │  row highlighted)       │ │
│                                                 └─────────────────────────┘ │
├ Team summary: grouped stat cards (Attacking / Passing / Defending)           ┤
└ Team shot map with ShotGlyph legend + totals (shots, on target, goals, xG)   ┘
```
- **Desktop:** video on the left (about 3/5) and the navigator on the right (2/5). The navigator scrolls inside its own panel, sized to the video's height.
- **Tablet and mobile:** video stays pinned at the top while scrolling, with the navigator below it and filter chips that scroll sideways.
- **Interaction:** clicking an event switches to its half's video if needed, jumps to the event time and plays it. The event is then marked as selected (highlighted row, `aria-current`, "Now" label on the video). Prev/next buttons and the arrow keys move through the filtered list.
- **Event types:** categories come from the existing `EVENT_CATEGORIES` / `EVENT_DEF_MAP` (labels, categories, icons from `event-icons`). Goals get their own marker. No new categories are invented, and unknown types fall under "Other" with a readable label.
- **States:** skeletons while loading; separate messages for "no authorized matches", "no video registered", "video can't play on this device" (with retry) and "no tagged events for this filter". Shot-map and stats errors are reported separately from video errors.
- **Style:** existing semantic tokens only (dark green-blue / mint, white cards, gold pills), tabular numbers, and text that passes AA contrast.

## Privacy (unchanged)
- No changes to the database, RLS, RPCs, migrations, taxonomy or video access. `getMyTeamMatch`, `listMyTeamMatches` and `listMyVideoSources` are reused as they are.
- Event cues already carry only type, period, source id and start/end times. No player, coordinates, ids or payload. The navigator shows only those fields.
- Video keeps loading through the existing authorized proxy path. No source URLs are rendered as text or links.
- Staff, coach and admin screens, and the player's own-stats tabs, are not touched.

## One optional question (default: skip)
Goals can be marked reliably only where the event type itself is a goal type. Telling apart "shot on target / saved / goal" on a shot event would need a team-level result field (no player, no position) on each cue in `getMyTeamMatch`. **By default the plan does not do this.** Shots show as "Shot" and goals use goal event types only. Approve it separately if you want it.

## Technical details
Files to change (presentation only):
- `src/components/player-profile/my-team-match.tsx`: becomes a thin container (queries, selected match/half/cue state).
- New, under `src/components/player-profile/team-video/`:
  - `match-header.tsx`
  - `half-tabs.tsx`
  - `team-video-player.tsx` (single active `<video>`, seek on request, now-playing overlay, prev/next, ±5s)
  - `event-navigator.tsx` (category chips with counts, sorted list, selection, keyboard)
  - `team-stats-summary.tsx` (stat groups)
  - `team-shot-map.tsx` (existing MapPitch + ShotGlyph + legend/totals)
- `src/lib/player-team-match/cues.ts` (pure): sort, group by period/source, map type → label/category via `EVENT_DEF_MAP`, format `mm:ss` plus match minute when `period` allows. Covered by `src/tests/unit/player-team-cues.test.ts`.
- `my-stats.tsx`: no change beyond keeping the tab mount.

Verification: run the cue unit tests and the existing privacy/proxy tests (`player-private-data`, `player-match-access`, `player-privacy-gates`, `video-proxy-auth`), then take Playwright screenshots at 1280, 820 and 390 px. Live checks with a player account still depend on a player session being available.
