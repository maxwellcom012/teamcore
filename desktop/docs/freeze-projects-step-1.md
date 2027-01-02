# Step 1 — Freeze frames and named project recovery

## Delivered
- Dedicated output-time freeze lane. Holds add output duration without trimming source video. Explicit start/end handles and centre drag, Detail/Fit, direct duration/edit/delete. Uses the existing pause model, shared timing, editor history and export path.
- Start handle changes source anchor and hold duration; end handle changes duration only. Duration limits remain 0.5–30 seconds. Pause-only graphics move with the pause; offsets are clamped when shortened.
- Hold timer starts after a successful source-frame seek, not during decoder settling. Invalidated seeks, source changes and removed pauses cannot start stale holds.
- Independently named local projects with New, Open, Rename and Save As. Each versioned project document owns scenes, library/timeline, board and last session; shared device settings/proxy metadata remain separate. Video bytes stay outside project files at their existing local paths.
- Previous workspace becomes Recovered workspace without deleting legacy files. Local documents retain last-valid backup. Project names must be nonempty and unique (case-insensitive). Save/switch rejects pending scene loads and running exports/events. Unreadable scenes are preserved, not silently replaced, and do not prevent switching or closing.
- Save Workspace includes an explicit source/scene pair. Reopening uses the per-source scene first and the certified saved source/scene pair as recovery. The exact historical cause on the user's installed device cannot be proven without that device's files; the former snapshot omitted scenes and loadScene swallowed parse/read errors as empty scenes, both confirmed in code and corrected.

## Verification
- 281 desktop tests across 31 files passed; desktop tsgo typecheck passed; latest web build check was OK.
- Synthetic video and uploaded Byron Otieno footage: 6 browser checks each for end/start/body drag, undo/redo, locking, delete/recreate and frozen pixel/source-frame identity followed by playback resume. Uploaded footage: 5.061007 seconds, 1920×1080, H.264, 50fps, progressive. Progressive input means interlacing is not the cause in this sample.
- Full ProjectStudio/Studio browser test using real local footage: ring/text/pause saved together; reload restored them; second project on same video stayed empty; original project preserved on switch; Save As copied additions; deliberately damaged scene remained intact while a new project could be created. No app module mocks or production auth changes; test-only shell selected/reopened the local clip.
- Existing runExport with real local FFmpeg: source 0–5s plus 3s hold at source frame 100/50fps, output 1920×1080 H.264/AAC 60fps, 8.021333s (container/audio rounding). Local run took 3.203s, not a Windows performance guarantee. H.264 decoded stills are not byte-identical due to lossy encoder quantization; observed mean grayscale differences across downscaled sampled hold frames were 0–0.526 levels, max 4/255. Browser held pixels were identical. No claim of general ghosting resolution for every recording.
- Independent review found a close/switch trap after failed scene reads; corrected via preserve/wait/write save policy and regression tests/browser damaged-scene check.

## Remaining
- Rebuilt Windows installer, native file-permission/disk recovery tests and real-device playback acceptance have not run here.
- No second/third reference-upgrade step, graphics-quality overhaul, installer build or GitHub sync was requested or performed during this step.
- Reference-level visualization quality is not claimed. Project file export/import and project deletion are not exposed.
