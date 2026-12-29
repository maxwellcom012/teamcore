# Phase 1 — Settings Foundation and Playback Improvements

## Scope and result

Windows-first incremental upgrade. macOS validation is deferred until release preparation. Hardware Detection and Video Benchmark are retained. No replacement of Tauri, Rust, React 19, Konva, FFmpeg, the video engine or the native export pipeline. No Phase 2 implementation or AI model integration.

### Functional in this increment

- Dedicated Settings Center with all 13 requested navigation sections, native dialog focus containment, Apply/Cancel and defaults.
- Typed, version-1 locally persisted app preferences: dark/light/system theme, playback rate, frame-step count, jump seconds, freeze duration, full-source looping and transport clock/timecode display.
- Project/source-specific defaults for new drawings: colour, thickness, camera tilt, continuous motion and speed. Separate storage and identity validation; existing drawings are not rewritten. Project defaults have their own Apply/Cancel/Restore actions.
- Existing workspace arrangements, visibility, reset and save remain connected. Workspace actions apply immediately, independently of global Cancel, as stated in the screen.
- On-demand native hardware report through the existing detect_hardware command: all adapters, separate memory models/budgets, CPU/RAM/cache and actual encoder probe status. Never automatic encoder selection; unavailable outside Tauri. Native invocation is not exercised here.
- Shortcuts suspended while settings are open. Invalid inputs rejected; unreadable storage fails closed; newer documents are never overwritten; writes are serialized and applied only after persistence succeeds.
- Existing source FPS/period, pitch calibration, manual follow, colour compositing and export controls are linked, not duplicated.
- Extensible section registry; future modules must provide a implemented consumer before editable controls are exposed.

### Deliberately unavailable (not completed features)

Language packs, startup preferences, OS notifications, customizable app shortcuts/conflict detection, automatic In/Out/snapping defaults, proxy/cache management, adaptive profiles, AI model/backend choice, export presets/history and custom project locations/backup management. Each section discloses its actual status. These are not fake enabled controls.

## Playback change and evidence

The Studio shell, Viewer, transport controls, source-FPS panel and error display now use selective snapshots rather than the entire clock. Timecode, pitch status, drawing canvas and timeline retain their exact frame-dependent subscriptions. Recording badges/tagging board subscribe to the clock only while recording. The media engine, seek pump, compositor clock, FPS measurement, scene timing and export timing remain unchanged.

Measured isolated React experiment in Chromium: 600 distinct frame-clock updates, flushed individually, generated **600 renders with the full-state hook and 0 with the shell selector**. A regression confirms the canonical store still emits all 600 notifications and ends at frame 600. This measures eliminated clock-triggered renders for static consumers, NOT total Studio rerenders, video FPS, seek speed or CPU improvement. Media-index updates and other non-clock state can still repaint the shell. No hardware performance claim is made.

GOP investigation: the existing engine coalesces scrubs, calls fastSeek only when available and finishes with an exact seek. Native probe currently reports keyframe_interval_seconds as unknown. No production keyframe index or GOP-aware algorithm was invented. The retained local benchmark tool remains the appropriate real-footage baseline; keyframe-index implementation is still future work.

## Verification

- 152 desktop tests passed in 23 files, with maxWorkers=2; includes 10 settings and 3 playback-selection/loop-gate regressions plus existing export, timeline, calibration, tagging and material tests.
- Desktop tsgo --noEmit passed.
- Desktop Vite production bundle passed. Warnings: large existing main bundle and Tauri static/dynamic import overlap; no build failure. This is a frontend bundle, not an EXE/MSI or native CI result.
- Main application's automatic build log: build OK. An additional root test run passed 1,249 tests; desktop tests are separate.
- Nine browser checks passed at 1280×1800: 13 sections/Cancel, Apply/disclosures, reload persistence, real local-video import/playback/three-frame steps/1.5x speed, new drawing style + Undo/Redo, modal shortcut protection, tagging a saved clip, full-source looping, isolated React comparison.
- Browser runtime: no page errors. Used a synthetic local six-second 1280×720/25fps MP4 and an isolated test session; no real account, no match footage upload and no external media service.
- Found and fixed transport buttons overlapping at narrow monitor width, verified by actual Next/Previous frame clicks. Light-theme contrast was corrected after screenshot inspection.

## Files

- desktop/src/core/settings/model.ts
- desktop/src/core/video/selection.ts
- desktop/src/ui/settings-center.tsx
- desktop/src/ui/studio.tsx
- desktop/src/ui/player.tsx
- desktop/src/editor/editor-panels.tsx
- desktop/src/services/shell/tauri-shell.ts
- desktop/src/styles.css
- desktop/src/tests/settings.test.ts
- desktop/src/tests/playback-selection.test.ts
- desktop/AGENTS.md (settings boundary rule moved from root)
- AGENTS.md, roadmap.md, desktop/docs/phase-1-verification.md

Temporary browser test entry files were removed; their bypassed local test session must never ship. No auth/permissions changes.

## Remaining verification and risks

Installed Windows trial on real football files remains required for sustained playback, seek latency, native settings writes, hardware scan and full native export. No new EXE/MSI or GitHub Actions run is claimed. Native macOS validation is deferred, not a blocker. Exact stepping depends on correct source FPS; this phase preserves source probing/manual adjustment. Hardware probes do not prove throughput or model compatibility. The Windows device report is evidence about that device only, never hardcoded configuration. Existing raw-video and project storage paths remain unchanged.

Phase 1 source increment is ready for Windows validation; it is not a certification of all settings modules or professional performance. Do not start Phase 2 without the owner's next instruction.
