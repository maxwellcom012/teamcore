# Player privacy and team video — 2 November 2026

## Status
Implemented additional repairs; **not fully accepted/verified** until a real player session exercises the complete matrix. No deploy or publish was performed. Database changes affect the shared backend immediately even without publishing.

## Repairs
- Canonical player match access requires active profile, non-deleted player and match, and either participation or squad membership (including substitutes/unused substitutes, excluding not_in_squad). Membership uses EXISTS, not a capped roster scan.
- A player-held video_library.view permission no longer qualifies as staff proxy access; existing staff roles and video permissions are checked together.
- Raw self-event RLS is closed. A sanitized authenticated own-actor RPC preserves personal event access without related-player identity, possession IDs or unrestricted metadata. My Analysis and personal maps return only the caller's directory/event rows.
- New My Stats → Team & Video view serves canonical collective statistics and anonymous team shot locations, complete registered match media and recorded team-video moments. No guessed URL, timing or source replacement.
- Registered source_url remains in the **membership-gated source listing** because native full-video and existing clip playback require it. Direct player Data API source access remains denied. The response excludes creator/update audit fields; URL delivery is deliberate media access, not individual-stat access. Upstream public URLs themselves cannot be revoked by this app after delivery.
- Proxy token travels in Authorization only; range/HEAD supported, private no-store caching. Existing URL-based clip-cutting API remains compatible.
- Assigned playlists return anonymized video cues for authorized matches instead of teammate event statistics/coordinates; staff result shape is preserved.
- Persisted query payloads are disabled, old cache version invalidated, identity transitions clear memory/persisted caches; local offline session data was not deleted.
- Staff dashboard now enforces its existing staff boundary server-side.
- Direct availability/open-injury RPCs now reject non-self callers without existing staff permissions; internal trigger/service calls are retained.

## Verification
- 96/96 tests passed in 10 focused/related files: player-private-data, player-match-access, player-privacy-gates, video-proxy-auth, video-permission-gates, video-clip, video-playback, team-statistics, ai-analyst-parity, legacy-compatibility-lock.
- Automatic typecheck/build: latest log at 07:29:48 UTC says build OK. No manual build/typecheck run.
- Edited-file lint: 0 errors, 1 pre-existing root error-component hook warning. Whole-repository lint remains previously known to contain extensive unrelated formatting errors; not certified clean.
- Staff browser session: populated /matches; KCB entries visible. Registered media: unauthenticated HEAD 401; authenticated HEAD 200; Range bytes=0-1023 GET 206/1024 bytes; Cache-Control private,no-store; request URL contains no access_token.
- **Actual playback**, separately from authorization: native video advanced to 2.000566 seconds, readyState 4, decoded width 1280. Screenshot /tmp/browser/privacy/staff-video.png captures real footage. This was an instrumentation video inserted into the staff page, not verification of the new player video tab.
- Migrations 0019/0020/0021/0022 SHA-256 hashes match the four newest ledger rows exactly. Current self-event policy is false; match policy invokes player_match_access; direct player video-source policy is absent. New functions have authenticated/service-role EXECUTE and no anon/PUBLIC grant.

## Acceptance matrix
| Rule | Evidence | Remaining |
|---|---|---|
| A Own individual data | Self gate and sanitized projection tests pass | Populated real-player personal totals/maps, and parity after removing related-actor rows |
| B No teammate individual data | Endpoint gates, raw-event RLS closure, projection tests; availability RPC guards | Direct player API/DB adversarial checks across every path |
| C Collective match/team data | Canonical team summary/map unit checks; membership-gated endpoint | Populated player Team & Video UI and every match |
| D Complete team videos/clips | Full registered sources and all timed event cues; staff actual media playback | Real-player full-video/chances/goals/set-piece playback, source failures and seeking |
| E Unauthorized squad | Membership RPC and fail-closed tests, database function inspection | Real-player outsider match, deleted/inactive profile, substitute/unused memberships |
| F Staff unchanged | Existing permission parameter tests; populated staff match list and video HTTP/playback | Every staff role/page/playlist path, not only admin |
| G No identity leakage | Own-only directory/events, anonymous collective projection; cache persistence disabled | Player exports, assigned playlist copy/labels and same-browser account switching |

The specific-player session request was refused because only workspace admins/owners can mint another auth user's session. The available session is the requesting administrator, not a player. Sign in as a player in the Lovable preview to enable the outstanding checks; no password needs to be shared in chat.

## Changed source
src/lib/player-match-access.ts; player-private-data.ts; player-team-match.ts; player-team-match.functions.ts; my-analysis.functions.ts; my-maps.functions.ts; player-statistics.functions.ts; clip-playlists.functions.ts; dashboard.functions.ts; src/components/player-profile/my-team-match.tsx; src/routes/_authenticated/my-stats.tsx; src/routes/api/public/video-proxy.ts; src/routes/__root.tsx; tests/unit/player-private-data.test.ts; player-match-access.test.ts; player-privacy-gates.test.ts; video-proxy-auth.test.ts; AGENTS.md; roadmap.md; migrations 0021/0022 and integration-generated types/history.

## Rollback guidance (not executed)
Do not restore the original related-player self-event policy or unguarded availability RPCs: that reopens confirmed privacy leaks. A safe application rollback leaves the tightened RLS/RPC guards installed and disables the new Team & Video view until coordinated repair. This can temporarily make older personal event views empty; do not claim older code is fully compatible.

If only the newly expanded squad membership must be reverted while keeping privacy protections, replace the match-access function body with the same identity/module/profile/player/match checks but remove its match_squads EXISTS branch. Keep participation EXISTS. Do not drop the function while the matches SELECT policy calls it.

For historical direct-video policy cleanup only (already effective):
```sql
DROP POLICY IF EXISTS players_view_own_match_video_sources ON public.match_video_sources;
```

No destructive rollback or unsafe privacy-restoration SQL was executed.