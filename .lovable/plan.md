# Video Library — resumable downloads, Downloads management, permissions

## 1. Preparing 20 clips without babysitting it

Clips are cut inside the app (the server has no video tooling), so the honest
version of "background" is a **queue that never loses work**:

- Pick the moments in a playlist and press **Prepare download**. A job is created
  with its clip list and appears immediately in **Downloads** as "Preparing 3 of 20".
- Each finished clip is stored on your device (browser storage), not in memory.
- You can move to any other page in the app and keep working — the queue keeps
  cutting.
- If you close the app or the phone sleeps, the job stays at the point it reached.
  Next time you open the app it continues from the next uncut clip; nothing already
  cut is repeated.
- When the last clip is cut, the row becomes **Ready** with a **Download folder**
  button — press it whenever you want, no re-cutting.
- Per-clip honesty stays: moments with no tagged video timing are listed as skipped
  in `clips.txt`, and a clip that truly fails keeps its reason while the rest finish.

No upload to a server: the prepared folder lives on the device that prepared it,
so it costs nothing and stays private. (If you later want folders available from
any device, that is an upload-to-storage add-on we can do separately.)

## 2. Downloads tab management

- A checkbox on every row plus **Select all**.
- **Delete selected** removes both the history record and the prepared file kept
  on the device, so the tab can be cleared completely.
- A running job can be **Cancelled**, which discards its part-cut clips.
- Row shows: playlist name, clips ready / total, size, date, status
  (Preparing / Paused / Ready / Failed) and the action button.

## 3. Permissions and top-bar icon

- Two new permissions, managed in Roles & permissions like every other:
  - `video_library.view` — sees the Video Library at all.
  - `video_library.download` — may prepare and download folders.
- Without `download`, playlists can still be watched; the prepare button and the
  Downloads tab are hidden.
- The Video Library entry moves out of the sidebar into the **top bar**, next to
  the notifications bell (film icon, tooltip "Video Library"), shown only to users
  with `video_library.view`.

## Technical notes

- Migration: insert the two permission rows and grant them to the roles that hold
  `stats.manage` today; extend `clip_exports` with nullable `job_state`
  (`preparing|ready|failed|cancelled`), `ready_count`, and `items` (jsonb clip
  plan) so a job can be resumed. Additive only, with GRANTs; existing rows keep
  working.
- New `src/lib/video-library/export-queue.ts`: job records in IndexedDB, cut clip
  bytes in IndexedDB/OPFS, single-flight worker loop with `parallelism 1` reusing
  the existing `cutOne`; resume on app start; ZIP assembled with `fflate` only at
  download time from the stored clips.
- `playlist-detail.tsx` prepare action becomes "enqueue job" (returns instantly);
  progress is read from the queue, not local component state.
- `video-library-view.tsx` Downloads tab gains selection state, Select all,
  Delete selected, Cancel, Download folder.
- `app-shell.tsx` top bar gets the icon link; remove the sidebar entry in
  `app-sidebar.tsx`.
- Clip windows, resolver, proxy route and file naming are untouched — same single
  timing engine.
- Verified on mobile width (390×1600) before delivery; English-only UI.
