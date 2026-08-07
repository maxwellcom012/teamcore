# Feasibility Study — Video Timeline Integration (Analysis Only)

**Status: study only. No code, no schema changes. Implementation starts only if you approve a phase at the end.**

## What the current codebase already gives us

Verified against the actual project, not assumptions:

- `match_events` already has **`video_offset_ms BIGINT`** and **`clock_ms BIGINT`** columns (added in the Phase 6 migration) — both unused today. The data model anticipated video sync.
- The tagging store (`tagging-store.ts`) runs a **millisecond-precision clock** and a multi-step pending-event wizard: `startEvent(type)` → pick player/location/receiver → `commitPending()`. The clock keeps ticking while the wizard is open — exactly the "start pass → video continues → receiver → submit" flow you described.
- The Visualization Center already wires **click selection** end-to-end: map glyph → `onSelect(id)` → workspace store → analysis panel. "Click a pass → do something" is already plumbed.
- `matches` has **no video column** today. No video infrastructure exists anywhere in the app.
- All downstream engines (analytics, statistics, dashboards, AI report, export) read only event type/coords/players/outcome — they ignore unknown columns.

## Answers to your 10 questions

**1. Clean integration or major changes?** Clean integration. The schema hook exists, the tagging clock exists, the click path exists. Everything needed is additive: one new table, two new nullable columns, one client-side video service, one upload UI. Zero changes to existing engines.

**2. Part of tagging workflow or independent service?** Hybrid, and both halves stay inside the Match domain:
- An independent **client-side** `MatchVideoProvider` (React context owning the `<video>` element, current time, seek, clip state machine). Not a backend service — the server runtime cannot process video, and every consumer is browser-side.
- The tagging workflow *consumes* it as an optional clock source; visualization *consumes* it read-only for seek/play. Backend stays thin: storage + signed URLs + one table.

**3. `video_start` + `video_end`, or only start?** **Store both, both nullable.**
- Start-only forces every consumer to hardcode clip length; a pass (~1s) and a build-up (10s+) differ wildly, and your core requirement — "plays and automatically stops at 01:24.210" — needs an end anyway.
- Start+end enables precise auto-stop, duration analytics, playlists without re-computation, and pre/post-roll (start−3s, end+2s) computed at playback time without touching stored data.
- Nullable is non-negotiable: live pitch-side tagging without video must keep working unchanged.

**4. Seconds, milliseconds, or frames?** **Integer milliseconds (BIGINT).** Matches the existing `video_offset_ms`/`clock_ms` columns; HTML5 `currentTime` converts at the boundary; frames would require storing per-video FPS (cameras vary: 25/30/50/60) for precision (33–40ms) that is already finer than human tagging reaction time (200–500ms). Float seconds invite rounding bugs in comparisons and JSON.

**5. Does the tagging workflow support start→…→submit naturally?** Yes — this is the strongest finding. `startEvent()` already fires when the analyst picks the event type; the wizard stays open through player/location/receiver; `commitPending()` fires at submit. Capturing `video_start_ms` at `startEvent` and `video_end_ms` at commit is a two-line conceptual change. Edge cases to design for: video paused mid-wizard (use last known time), instant events (fouls — start = end), edit mode (keep original timestamps, offer re-sync).

**6. Effect on Analytics / Statistics / Dashboard / Reports / AI?** **Isolated in the Match domain.** Every engine reads type/coords/players/outcome and ignores new columns. The only shared-surface touch is the events query selecting two more fields. Later consumers (AI report citing timestamps, export embedding clip links, playlists) are opt-in reads — no redesign.

**7. Video storage options:**
| Option | Verdict |
|---|---|
| YouTube unlisted | Rejected for production: iframe seek precision ~±0.5s, no signed URLs, link leaks, branding/ToS, no download for reports. Acceptable only as a quick demo hack. |
| VPS storage | Rejected: you become the CDN — bandwidth cost, no edge cache, range-request and backup burden; conflicts with the serverless architecture. |
| Cloudflare R2 | Best raw economics (zero egress fees, native range requests, same vendor as hosting) but adds a new service, keys, and signing code. |
| Supabase Storage | **Recommended now**: already the app's backend — RLS-secured private bucket, signed URLs, resumable (tus) uploads for 2–4GB files, range requests through the CDN. Cons: storage/egress cost at video scale. |

Design the schema with a `provider` enum (`supabase`/`r2`/`youtube`/`external`) so R2 or YouTube slots in later **without a migration**. Also: exclude video paths from the service worker cache (2–4GB files would destroy the PWA cache); offline = events still taggable, video simply unavailable.

**8. Click point → seek → play → auto-stop: achievable?** Yes, standard HTML5 video API: set `currentTime`, `play()`, then a `requestAnimationFrame` loop pauses at `video_end_ms` (~100–250ms stop accuracy; pre-roll makes it forgiving). Seek precision depends on the file's keyframe interval — recommend 1–2s keyframe encoding, or accept ±0.5s absorbed by pre-roll. Needs a small clip state machine (idle → loading → playing-clip → paused) and play buttons in the timeline, analysis panel, and selected-event card. No exotic APIs, works on iOS/Android/desktop.

**9. Scale to playlists / all passes / AI examples / player playlists without DB redesign?** Yes. With start/end on `match_events`, every playlist is a filtered, ordered query over existing rows — "all key passes by player X across the season" needs no schema change; events carry `match_id` so cross-match video resolution works. A `video_playlists` table is only needed later if users want to *save/share* playlists — a feature table, not a redesign.

**10. Build now or postpone?** **Build now, in phases.** Three reasons: (a) the data-model decision was already made in Phase 6 (`video_offset_ms` exists) — this is completing it, not starting it; (b) every match tagged *without* timestamps becomes expensive retro-syncing manual work later — capturing at tagging time is free; (c) every future feature you listed (AI report citations, player playlists, video export) is blocked on this data existing. The real risk is not code, it's **clock sync** — solved below.

## Recommended architecture (if approved)

```text
match_videos (new table)                match_events (extended)
  id, match_id FK, label                  video_offset_ms  = start (exists)
  period, sort_order                    + video_end_ms     (new, nullable)
  provider, storage_path                + video_id FK      (new, nullable)
  duration_ms, sync_offset_ms  ────────►  minute/second/period unchanged
```

- **Two-clock solution:** keep match minute/second exactly as today; store *raw video time* on events. `sync_offset_ms` per video maps video-time ↔ match-time, with a calibration UI ("mark kickoff", ± nudge). This kills the drift problem.
- **Multi-file ready:** one row per half/angle in `match_videos`; events point at the right file.
- **RLS:** private bucket + signed URLs (1h); view = match_analysis.view, upload/manage = match_analysis.manage. Players (own-match clips) deferred to a later phase.

## Phased roadmap (each phase separately approvable)

- **V1 — Core loop:** migration (`match_videos`, 2 columns), storage bucket + resumable upload UI in match edit, `MatchVideoProvider`, tagging start/end capture, docked player in tagging workspace, click-event → play-clip in Visualization Center, SW cache exclusion.
- **V2 — Consumption:** timeline play buttons, clip playlists (all passes / all recoveries), keyboard shortcuts, sync calibration UI polish.
- **V3 — Intelligence:** AI report timestamp citations, player/team profile clip links, saved playlists table, export embedding.

V1 is a medium, self-contained feature. Nothing in V1 touches analytics, statistics, wellness, attendance, or any other module.
