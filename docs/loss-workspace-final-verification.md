# Possession-loss final verification — 1 November 2026

Starting revision: `75996be4eee6ae06f438f8ebcd57d3fd398a5137`.
Verified source fix revision observed: `1495e6be5cec41e3b06ff1cdb1226381b74aa212`.

## Scope and fixes

Only `src/components/visual-intelligence/loss/loss-workspace.tsx` changed application behavior in this pass:
- Evidence drawer close/replacement cancels a pending clip-source read through the existing provider cancellation token.
- Timeline bars explicitly override the button minimum height so small counts do not acquire the default control height.
- Removed unused outcome-label import and trailing whitespace.

Canonical definitions, sequence ordering, coordinate normalization, match scope, database, snapshots, fixtures and baseline constants were not changed. No deployment or manual Git mutation was performed; the platform records edits automatically.

## Commands and results

Final commands, after source/test edits:

```text
bunx vitest run src/tests/unit/visual-loss-records.test.ts
20 tests passed, 0 failed, 0 skipped.

bunx vitest run src/tests/unit/ai-analyst-parity.test.ts src/tests/unit/legacy-compatibility-lock.test.ts
9 parity + 23 legacy tests passed, 0 failed, 0 skipped.

git diff --check
git status --short
git diff 75996be4
```

Whitespace check passed. Working-tree status was clean after automatic recording of application edits. Both the starting revision's full first-parent diff and this pass's complete diff were inspected. Full-suite and unrelated Stage F2 tests were not run. Requested parity/legacy tests read their existing frozen fixture; no fixture was modified.

The project's harness owns compilation/typechecking. No manual `bun run build`, `tsc`, or `tsgo` was run. Latest observed `/tmp/observability/build-errors.log` entry after source repair: `2026-11-01T08:55:17Z — build OK`. An independent standalone typecheck result is therefore not claimed. Existing server-function deprecation warnings remain unrelated to this change.

## Actual loaded dataset, not frozen baseline

Authenticated route: `/team/out-of-possession?view=transitions`.
Existing default filter scope: **19 matches, 2,007 canonical loss records**. This is not the historical 18-match/1,916-loss baseline. The records were inspected from the already-loaded workspace in the browser; no separate bulk real-data analytics run was performed.

| View / evidence | Included | Excluded or separately accounted |
|---|---:|---:|
| Canonical total | 2,007 | 0 |
| Map coordinates | 2,007 located | 0 unlocated |
| Reasons | 2,007 known | 0 unknown |
| Player tags | 2,007 tagged | 0 untagged |
| Follow-up categories | 2,007 | Includes 8 with no follow-up |
| Timeline | 1,893 plotted | 0 unknown minute + 114 outside 0–130 |
| Period | 2,007 known | 0 unknown |
| Recorded event video link | 595 source IDs + valid offsets | 1,412 unlinked; these are not verified playable sources |

Reasons: unsuccessful pass 885; turnover tag ending a canonical possession 387; unsuccessful cross 188; dribble 167; long ball 162; foul committed 103; through ball 71; offside 28; corner conceded 16. Sum = 2,007. The 387 canonical turnover-ending possessions are **not** the raw `turnover_lost` tag count; the latter remains explicitly unavailable in this section.

Follow-ups: own on-ball 976; own regain 315; own defensive 297; other recorded 216; restart 193; none 8; conceded goal 2; opponent-tag category 0. Sum = 2,007. These are legacy associations, not certified chronology or causal opponent responses.

Recorded periods: first half 1,054; second half 953. Timeline plots 985 first-half + 908 second-half; separately discloses 114 out-of-range records. Outcome distribution: tagged regain 453; conceded goal linked 3; defensive only 248; no classified window response 1,303. Sum = 2,007. All 453 regain distances remain withheld because no canonical certification producer exists. Lack of same-clock ties does not certify order.

All records have player IDs, but several IDs are absent from the currently visible roster and render as Unknown player. They remain separate IDs and counted; no names were invented.

## Browser checks and limitations

Script: `/tmp/browser/loss-final/verify.py`; executed with `python3 /tmp/browser/loss-final/verify.py`. Temporary scripts/screenshots are not persistent deliverables.

- Desktop 1280×1800, mobile 390×844 inspected visually; no page-level horizontal overflow.
- Zone 12: 289 losses. Zone 12 + unsuccessful pass + first half: 24 losses, 23 plotted minutes + 1 out-of-range; 9 tagged regains + 15 no-classified-response outcomes. Header/map/reasons/player list/event list use this same selection.
- Selected a real loss row; drawer showed that exact event. Missing video disabled Play clip, with explicit explanation.
- Reset restored 2,007. Selecting another zone replaces the zone rather than intersecting two zones (Zone 2 restored 60). Zone + zero-count recorded-minute bucket produced 0 records and explicit empty state.
- Registered linked event: APS BOMET first-half cross by Bett Brian, event `2e1367e8-736b-4818-b6f6-a7ba2fb594c5`. Explicit-source lookup enabled Play clip with "playability not certified" disclosure.
- Playback attempt did **not** establish playable video: browser reported `net::ERR_NAME_NOT_RESOLVED`; media stayed unready. An earlier attempt emitted media error code 4. This requires a working persistent source, not invented source fallback.
- Immediate provider open then close with that real event left 0 dialogs after asynchronous resolution; rapid opens of two real linked events retained the latest event ID. These race checks exercised the live provider through its React context because the modal UI cannot open two event rows simultaneously. They did not use mock events/sources. The drawer close/replacement cancellation is also wired in the source.
- Ordinary navigation/filter/drawer/mobile checks produced no console/page errors. The playback-inclusive run produced the external media network error above and no page exception. Do not claim an error-free full playback flow.
- No real player account test occurred; player-privacy work remains blocked.

## Minimal player-privacy proposal — NOT APPLIED

This is a separately authorized migration/security task, not UI-only work.

### Policies requiring changes

1. Replace `public.match_events` policy `players_view_own_match_events`. Remove the `related_player_id` branch that exposes another player's full raw row. For the self raw-data branch require `player_id` to belong to the authenticated account, active module and non-deleted event/player. A related contribution (for example assist credit) must be computed server-side and projected as the caller's own aggregate, not delivered as the teammate's shot row.
2. Staff policies `match_events_view`, `match_player_stats_view`, `match_squads_view` and staff participation policies must explicitly exclude player-only access paths if player accounts can be assigned their underlying broad permissions. Preserve admin/coach/staff capabilities through the existing protected role/permission model. Do not grant `match_analysis.view` to players to unlock collective stats. Check snapshot/cache policies and callable RPC grants to ensure players cannot bypass the aggregate endpoint.
3. Retain existing self participation and match-result read policies. Do not broaden `matches` SELECT merely to supply squad-public information: the new endpoint projects safe match metadata after verifying squad membership. All policies must retain module/deletion constraints. No anonymous access.

### Server endpoints requiring changes

- `getPlayerStatisticsDataset` (`src/lib/player-statistics.functions.ts`): `stats.view` is held by players and must not alone authorize a requested non-self player ID. Derive self identity from authenticated profile; non-self access requires existing staff-role-qualified analytics permissions. Preserve staff output. Return self-owned primary events only; related contribution totals use a safe self projection.
- `getPlayerAnalysisDataset` (`src/lib/player-analysis.functions.ts`): reject player-only callers from squad-wide dataset even when they hold `stats.view`. Maintain authorized staff access; do not repurpose this raw endpoint for collective reads.
- `getMyAnalysis` (`src/lib/my-analysis.functions.ts`) and `getMyMatchMapData` (`src/lib/my-maps.functions.ts`): remove teammate primary-actor rows selected via the related actor. Preserve own maps and own radar computation; self assist/contribution credits stay aggregate-only. Limit any teammate directory to explicitly squad-public identity fields, never metrics, participation minutes or event references.
- Review `getSquadStatisticsDataset`, team/match statistics, player profile queries and all other whole-player/raw-event endpoint callers for the same `stats.view` assumption. Require staff-qualified access before raw/cached reads. A route guard is not endpoint authorization.

### New safe collective endpoint contract

Proposed authenticated `getSquadCollectiveMatchSummary({ matchId })` accepts **only a validated match UUID**, never a player/filter-by-player argument. Returns allowlisted match result/details (match ID, opponent display name, recorded kickoff, competition, venue, status, score) and canonical collective totals (attempts/shots, goals, chances created, recorded xG only if the existing canonical engine supports it).

For the squad chance/shot map return **aggregated spatial cells** `{ zone, shotCount, goalCount, chanceCount, xgTotal? }`, using existing orientation/geometry. No point-per-event array. No event IDs, player IDs/names, related IDs, possession IDs, exact event timestamps, video references, metadata/tags, contributor breakdown, rankings, individual maps, or drill-down links. Include located/unlocated and source coverage denominators. Exact map resolution/low-count release policy needs product approval: small cells can identify a single shot, so use sufficiently coarse cells and never enable player/group filters. A point-level map cannot be assumed anonymous merely because names were removed.

### Squad access validation

Use `requireSupabaseAuth` and the caller's RLS client to resolve their non-deleted player profile. Validate module active and a non-deleted requested match. Require a verified squad/participation link for that player and match before privileged team-wide computation. The current self participation policy proves only played/registered participation; it does not safely establish access for every squad member who did not play. A squad-membership check against existing `match_squads`, server-side after resolving the player, needs an explicit approved rule for unused substitutes/roster members. Do not infer squad membership from season, email, or client storage. Staff access keeps its existing permission checks.

Only after membership is established may a privileged server helper read canonical whole-match inputs and return the anonymous projection. Keep all raw rows server-side. Bind any cache to approved match scope and privacy-contract version; do not share staff/player payloads or use a player argument to retrieve another individual's data.

### Tests required in that authorized security task

- Real authenticated RLS sessions: player cannot SELECT teammate primary event, including a row where they are related actor; cannot SELECT teammate stats/participations; cannot retrieve raw snapshots/cache/RPC payloads. Own approved primary rows and match result access still work.
- Endpoint tests: player `stats.view` cannot retrieve a non-self requested player, squad raw dataset, comparison/ranking/maps or contribution table. Manipulated player ID/match ID rejected. Own aggregate assist credit preserved without teammate shot fields.
- Authorized player squad match returns collective totals/map cells with concrete fixture values. Non-member, signed-out, deleted match/profile/participation and disabled module deny. Unused-substitute rule tested explicitly once approved.
- Serialization allowlist rejects event/player/related/video IDs, timestamps and nested teammate records. Spatial totals conserve located + unlocated, using the same canonical source; no identity-bearing drill-down.
- Coach/admin/staff authorized reads remain unchanged; unauthorized staff still denied. Mixed role precedence documented and tested; no reliance on localStorage roles.

No policy/migration, database writes or endpoint permission changes have been applied in this verification pass.