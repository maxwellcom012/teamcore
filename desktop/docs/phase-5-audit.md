# Phase 5 — timeline architecture audit and implementation plan

## Existing architecture confirmed before editing

- `ui/edit-timeline.tsx` already renders one coloured coding row per folder, numbered clip blocks, a shared playhead, a ruler, clip-edge/body dragging, graphics timing rows and Pause Blocks.
- `services/export/clip-library.ts` owns non-destructive source references, folders, trim ranges, selection, ordering, splitting, duplication, relinking and export jobs. `restoreLibrary` is the existing compatibility boundary.
- `editor/document.ts` already has bounded real undo/redo for annotation scenes. `editor/timing.ts` owns presentation time, Pause Blocks, clip pieces and tracked graphics; `export-runner.ts` consumes those pieces, so pauses are not a preview-only feature.
- `ui/studio.tsx` persists the clip library, scenes, tagging board and session through the local key/value shell. `saveWorkspace` and close protection already exist.
- `services/video/element-video-engine.ts` owns the playback clock, frame stepping, speed, proxy switching and seek coalescing. The timeline must not create another playback clock.
- `services/export/export-runner.ts` and `native-export.ts` are the existing native FFmpeg export path. Playlists must become ordered `ExportJob` inputs to this path, not a second renderer.
- `core/performance/resources.ts` already admits thumbnail, metadata and proxy work. Export already makes the performance manager exclusive. No competing background queue is needed.
- The current player has no supported additional-video or additional-audio track API. Those track types must not be shown as functional. Original audio remains part of the existing video/export path.

## Gaps this phase addresses

1. Clip edits have no timeline-owned undo/redo history; graphics history is separate.
2. There are no persistent analyst markers or marker categories.
3. The export strip is an ordered selection, not a named playable playlist with next/previous navigation.
4. Zoom is page-based, with no continuous pan, pointer-anchored zoom, configurable snapping or playhead/clip navigation.
5. Track visibility, locking, height and ordering are not represented in a durable document.
6. Clip ranges are floating-point seconds without an explicit frame/time basis.
7. Export checks the processor exit code but does not probe each completed output before reporting success.
8. Library and timeline metadata are saved separately without a revisioned recovery snapshot or dirty-state reporting.

## Implementation plan

1. Add a versioned timeline document and external store: markers, playlists, track state, library snapshots, dirty revision and bounded undo/redo. Keep existing `ClipLibrary` as the clip data model and migrate old saves unchanged.
2. Add pure time helpers for integer-frame ranges where a reliable rate is available, explicit time-based fallback, snapping and anchor-preserving viewport zoom. Do not claim VFR certification.
3. Extend the existing coding timeline UI with ordered tracks, lock/visibility/height controls, continuous viewport navigation, markers, multi-selection and a playlist lane. Keep all existing tagging, graphics, pause and export controls.
4. Route playlist playback through the existing `VideoEngine` and playlist export through `runExport`. Add ffprobe validation of each completed output.
5. Integrate timeline undo/redo with the Phase 4 shortcut catalogue without taking keys from existing tools; ignore typing targets.
6. Persist a single revisioned recovery snapshot in addition to the legacy library file, and report dirty/saved state honestly.
7. Add unit/integration tests first for every editing rule, then run desktop TypeScript/tests/build and Chromium interaction checks. Native Windows and real-footage checks remain separate acceptance work.
