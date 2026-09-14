# Video Library — Playlists across matches + clip downloads (ZIP)

A new main section, **Video Library**, that collects every playlist an analyst
builds and every download they prepared. Playlists are no longer tied to one
match: one playlist can mix moments from different matches, different players,
team situations and whole sequences.

## What the user gets

**1. "Add to playlist" everywhere video already works**
- Match Visualization (event maps, clip lists, sequences)
- Team Profile pages
- Player Analysis and the player's own My Stats
- One shared button/menu: pick an existing playlist or create a new named one.
  It appears on single events, on multi-selected events, and on whole sequences.

**2. Video Library page** (new item in the main navigation)
- **Playlists tab**: all playlists with name, number of moments, how many have
  video, which matches they cover, last updated. Open one to watch it clip by
  clip (same player used today), reorder, rename, remove moments, duplicate,
  delete. Each playlist is private to its creator, with a **Share with staff**
  toggle that makes it visible to other staff (players only ever see their own).
- **Downloads tab**: history of prepared downloads — playlist name, number of
  clips, size, date, and a re-download button while the file is still available
  in the browser session, plus honest status for failed or partial ones.

**3. Preparing a download**
- Inside a playlist, tick the moments you want (or "select all with video").
- "Prepare download" cuts each selected moment out of that match's video using
  the timing stored during tagging (with the same pre/post-roll padding the
  player uses), shows per-clip progress, then packs everything into one ZIP.
- Inside the ZIP: one folder, files named
  `01_Collins-Okumu_TEST-vs-SHABANA-FC_Pass.mp4` (order number, player, match,
  event type), plus a small `clips.txt` listing each clip with match time,
  video time, period and outcome.
- Only moments that have a video timestamp from tagging can be cut. Anything
  else is listed clearly as "no video timing" and is skipped instead of being
  faked. If a match video cannot be read by the browser, that clip is reported
  as failed with the reason and the rest of the ZIP still completes.

**4. Groundwork for the next stage (Video Editor)**
Playlists, playlist items and clip windows are stored as data (match, event,
start/end, label, order), so the coming highlights/analysis editor can open a
playlist directly, adjust in/out points and add drawings without any rebuild.

## Technical notes

- New tables: `clip_playlists` (name, description, owner, `is_shared`,
  timestamps) and `clip_playlist_items` (playlist, order index, kind
  `event|sequence`, match id, event id, sequence id, label, optional in/out
  override). Both with grants + RLS: owner full access, staff read when
  `is_shared`, players restricted to their own playlists containing their own
  events. A `clip_exports` table records download history (playlist, clip
  count, status, created_at).
- Existing per-match localStorage playlists (`src/lib/matches/clip-playlists.ts`)
  become the pure ordering/label helpers; persistence moves to server functions
  in `src/lib/clip-playlists.functions.ts` (list/create/rename/share/delete,
  add/remove/reorder items). One-time silent import of local playlists on first
  visit so nothing is lost.
- Clip resolution stays the single existing engine (`resolveClip`,
  `video-clip.ts`, session URL registry). No second timing system.
- Cutting and zipping happen in the browser (the app runs on a serverless edge
  runtime with no video tooling, and local files only exist in the browser):
  WebCodecs-based cutting via `mediabunny` plus `fflate` for the ZIP, run in a
  worker with progress reporting and a hard cap on concurrent clips. Sources
  that the browser cannot fetch (CORS) or local files not attached this session
  are reported per clip.
- New route `src/routes/_authenticated/video-library.tsx` with the two tabs, and
  a compact "Add to playlist" component reused by visualization, team profile,
  player analysis and my-stats — no duplicated playlist UI.
- Mobile/PWA verified with Playwright at phone width before delivery; download
  preparation is offered on mobile with a clear warning about size.
- English-only UI. No schema-breaking changes, no edits to tagged data.

## Order of work

1. Tables + server functions + RLS, local-playlist import.
2. Shared "Add to playlist" control wired into all video surfaces.
3. Video Library page: playlists tab (watch, reorder, share).
4. Clip cutting + ZIP pipeline with progress and honest per-clip status.
5. Downloads tab history, mobile pass, tests.
