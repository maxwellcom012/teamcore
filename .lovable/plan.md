# Mandatory video moments for every tagged action

Every tagged action must carry its own moment on the video: the instant of the action (pass played) and the instant it ends (received / blocked / out). Forgetting the video step must be impossible, so a third pass in a chain can never inherit the second pass's time.

## What changes for the analyst

1. Tagging requires an attached video. If no video is attached for the current half, the event buttons are disabled with one clear message: attach the match video (link or file) before tagging.
2. Each tag now has two explicit video steps shown in the tag panel:
   - Mark action moment (keyboard: S)
   - Mark end moment (keyboard: E) — the receive / block / out instant
   Both show mm:ss and turn green once set. Pressing again re-marks at the current video position.
3. When a tag opens, the current video position is offered as a suggestion, but it counts as set only if the video has moved past the previous saved action. Otherwise both steps stay empty and must be marked.
4. Save is blocked, with a plain message next to the offending step, when:
   - the action moment is missing
   - the end moment is missing
   - the end moment is not after the action moment
   - the action moment is not after the previous saved action's end moment (the "forgot to move the video" case)
   No override, no invented time.
5. Sequence mode keeps chaining after a completed pass, but the next action opens with both video steps empty, so pass 3 cannot reuse pass 2's time. The chain strip shows the last marked moment for reference.
6. Timeline markers: each saved action's moment stays visible on the video timeline, and the pending action's marked start/end appear as a highlighted span while tagging.

Nothing about the resulting sequence changes: three passes remain three separate events, and the engine keeps deriving build-up / progression / thirds / box entries / outcome as it does today.

## Technical notes

- `src/lib/matches/tagging-validation.ts`: extend `TaggingCandidate` with `videoEndMs` and `previousVideoEndMs`, and add blocking issues `video_start_missing`, `video_end_missing`, `video_end_not_after_start`, `video_start_not_after_previous`. Keep the module pure; the existing warning becomes a blocking rule when a video is attached.
- `src/components/matches/tagging/tagging-store.ts`: add `videoStartMs` / `videoEndMs` to `PendingEvent` plus `markVideoStart` / `markVideoEnd` actions, so marks live in the pending tag (and survive local draft recovery) instead of the implicit `tagStampRef` snapshot.
- `src/components/matches/tagging/tagging-workspace.tsx`: `beginEvent` only pre-fills the marks when the live position is beyond the last saved own action's `video_end_ms`; `commitPending` reads `pending.videoStartMs/videoEndMs` for `video_start_ms` / `video_end_ms` / `clock_ms` / `minute` / `second` (derived from the marked start via existing `videoMsToElapsedMs` + `floorToMinuteSecond`); sequence chaining clears both marks; gate the palette when `videoDriven` is false. Track the last saved moment from the loaded events (max `video_end_ms` in the current period) so validation works after a reload.
- New small marking UI inside `event-details-form.tsx` (or a sibling `video-moment-marker.tsx`) driven by props — presentation only, using the existing `use-video-store` read/seek API.
- Keyboard: register S / E in the existing shortcut layer, respecting input-focus guards.
- Unchanged: database schema, taxonomy, outcome/shot logic, sequence engine, video resolver, autosave, offline queue, revisions/history, historical events (they are never re-validated or rewritten).

## Verification

Unit tests for the new validation rules (missing start, missing end, end before start, repeated moment, valid chain), plus the existing suites, typecheck and production build.
