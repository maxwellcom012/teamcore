# My Stats — a full personal analysis page for every player

Goal: each player (and each goalkeeper) opens **My Stats** and sees only their own numbers, their own radar, their own maps, and can play the video of any moment — with nobody else's data visible.

## What the player will see

Three tabs on the page:

**1. My Statistics**
Numbers grouped the way coaches speak, instead of the current flat list:
- **In Possession** — passing, progression, crosses, dribbles, box touches, shots, goals, assists, chances created, ball losses.
- **Out of Possession** — tackles, interceptions, clearances, blocks, duels, aerial duels, balls won, fouls.
- **Set Pieces** — corners, free kicks, throw-ins, goal kicks, penalties.
- **Goalkeeping** — shown only for goalkeepers: saves, goals conceded, goal kicks, distribution and long-ball accuracy. A goalkeeper sees the Goalkeeping group as their main group; outfield players never see it.
Each group keeps Total / Per-90 switching, participation summary and match history as today.

**2. My Individual Analysis**
The same individual card the coaching staff uses, but locked to the signed-in player:
- position radar (goalkeeper radar for keepers),
- strengths and development areas,
- key statistics, expected-goals block, touch heatmap, form across matches.
No player picker and no comparison with teammates.
Radar scores are still measured against the squad group for that position, but only the player's own score is sent to their device — teammates' values never leave the server.

**3. My Maps & Video**
- The existing personal match maps, per match and per map type.
- Clicking any point on a map opens the video of that exact moment.
- A new **My video clips** list: every own tagged action that has a video moment, grouped by match, playable in one click; actions without a video moment are listed honestly as "no video moment".

## Technical section

**Data access (no schema changes)**
- New `src/lib/my-analysis.functions.ts`:
  - `getMyAnalysis()` — resolves the caller's `players` row via `profile_id`, then builds the squad-wide analysis dataset server-side (privileged read inside the handler) purely to compute cohort normalization, runs the existing pure engine (`createPlayerAnalysisEngine`, `templateForPosition`, `radar`), and returns **only** the caller's `PlayerAnalysis`, their radar scores, their template, their own events, and match metadata.
  - `listMyVideoSources({ matchId })` — verifies the caller participated in that match, then returns that match's video source rows. Needed because `match_video_sources` has no player self-read policy; verification happens in the handler.
- No new tables, no policy widening, no data edits.

**Frontend**
- `MultiMatchClipProvider` gains an optional source-fetcher prop so the player page can pass `listMyVideoSources` while staff pages keep `listVideoSources`. Clip resolution, overlay and session URL registry stay shared.
- `src/components/player-profile/my-stats-groups.tsx` — presentation mapping from existing metric sections to In/Out of Possession, Set Pieces, Goalkeeping (GK-only gating by `primary_position === "GK"` / goalkeeper template).
- `src/components/player-profile/my-individual-analysis.tsx` — reuses `AnalysisRadar`, `ProfileSummary`, `KeyStats`, `XgBlock`, `TouchHeatmap`, `MatchTrend`, `PlayerEventMap` on the self-scoped payload.
- `src/components/player-profile/my-clip-list.tsx` — own events with video timing, grouped by match, opening the shared clip player.
- `src/routes/_authenticated/my-stats.tsx` — three tabs, page wrapped once in the clip provider; existing permission and non-player redirect behaviour unchanged.
- Add a `free_kicks` metric to the player metric registry so the Set Pieces group is complete (event type already exists).

**Tests**
- Unit test: the self payload contains exactly one player and no other player's events.
- Unit test: goalkeeper grouping shows Goalkeeping and outfield grouping does not.
- Unit test: set-piece group covers corners, free kicks, throw-ins, goal kicks, penalties.
