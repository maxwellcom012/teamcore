# TeamCore Desktop Studio

A standalone desktop application (Tauri + React) for professional football video
analysis and telestration. It lives beside the TeamCore web platform and does not
modify it: no shared build, no route changes, no database schema changes. It signs
in with the same TeamCore accounts and reads the same backend.

## Layers

| Layer | Folder | Responsibility |
| --- | --- | --- |
| 1. Desktop shell | `src/services/shell` | Native window, local video files, cache folder, capabilities |
| 2. Video engine | `src/services/video` | Open clip, playback, frame stepping, frame capture |
| 3. Telestration / editor | `src/services/telestration` | Shapes, layers, keyframe animation, compositing |
| 4. Segmentation / tracking | `src/services/segmentation` | Real instance segmentation via a service + manual masks |
| 5. Cloud sync | `src/services/cloud` | TeamCore auth, match lookup, offline scene outbox |
| 6. Export | `src/services/export` | Stills composited exactly like the viewer, job queue |

`src/core/contracts` holds the interfaces every layer is written against, so a local
GPU model, an FFmpeg processor or a Python AI service can be added without touching
the UI. `src/runtime.ts` is the single composition root.

## Player isolation policy

- No grass / chroma-key colour detection. Ever.
- No fake or approximated automatic masks.
- When no segmentation service is configured the app says so plainly and offers the
  manual player mask, which is always available.
- The service contract is fixed: `POST /player-segmentation` and `POST /player-tracking`
  return per-player masks with `trackingId`, `confidence`, `bbox` and an alpha mask.

## Compositing order

`video → ground annotations → player masks → player foreground → above-player
annotations → text`. Drawings never modify the source video; compositing is
presentation only, and export uses the same path so occlusion is preserved.

## Running it

```bash
cd desktop
cp .env.example .env.development   # fill in the TeamCore connection values
npm install
npm run dev            # React UI in the browser, for fast UI work
npm run desktop:dev    # native window (needs Rust + platform WebView)
npm run desktop:build  # installers for Windows / macOS
```

`npm run desktop:*` requires a local Rust toolchain and the platform WebView, so run
those on Windows or macOS, not in a headless container.

## Checks

```bash
npm run typecheck
npm run test
npm run build
```

## Next phases

1. Connect a real instance-segmentation runtime (local GPU or service) and mask tracking.
2. FFmpeg media processor: proxies, clip cutting, video export.
3. Local cache of frames and masks plus background job progress in the status bar.
4. Full drawing toolset and Tactical Decks shared with the web platform.
