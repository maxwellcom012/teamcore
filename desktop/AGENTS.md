- Desktop Studio settings live in `desktop/src/core/settings` as versioned typed local documents separate from clips/scenes; only implemented consumers get controls, and frame-clock consumers stay isolated from the Studio shell via selective video subscriptions.

- Desktop proxies live in `src/core/proxy` and the isolated Rust `src-tauri/proxy` crate; durable jobs use the shell store, while only the native service owns managed-cache writes/deletion and FFmpeg cancellation, so previews never replace canonical original media or export inputs.

- Performance decisions live in `src/core/performance` and its service manager; native samples stay separate from playback metrics and proxy/thumbnail/metadata producers share resource admission, never a replacement durable proxy queue — prevents competing workers and fabricated hardware claims.

- Shell chrome is styled only by the final "Phase 4 design system" layer of `src/styles.css` (same token names); layout lives in `src/ui/workspace.tsx` as one versioned document with a separate layout per workspace, and the side-panel tab is part of that layout — so panels, presets and persistence cannot drift.

- Every keyboard shortcut is listed in `src/core/shortcuts/registry.ts` and every key handler uses its `isTypingTarget`; the sheet, Settings and conflict checks read that catalogue, so documented keys cannot differ from real ones.

- Timeline markers, playlists, track state and clip history live in `src/core/timeline`; the UI and export consume its document/store and the existing video engine/export planner, so no second playback clock, playlist clip model or timeline-specific timing rule can diverge.

- Annotation motion lives in `src/core/motion` and optional scene-object data; editor, frozen-frame preview and FFmpeg overlays share evaluation and existing presentation timing, so keyframes never depend on component state or a second video clock.

- Named projects use `src/core/projects/local-projects.ts` to scope scene/session/clip storage into versioned local documents with last-valid backups; switching remounts the workspace and saving requires scene readiness, preventing cross-project overwrites and empty recovery saves.

- Interlaced footage is handled only by `src/services/video/picture-cleaner.ts` (pixel-measured, preview) and the shared `DEINTERLACE` filter in export/proxy; paused-picture readers repaint from the engine's `pictureRevision`, never from seek completion — so a still frame cannot show two moments or a stale copy.
