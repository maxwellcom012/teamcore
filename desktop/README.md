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

- Optional GPU grass chroma key is a colour-based presentation effect, not player segmentation. Green kits and grass-like objects can be keyed too. All frames remain on device.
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
bun install
bun run dev            # React UI in the browser, for fast UI work
bun run desktop:dev    # native window (needs Rust + platform WebView)
bun run desktop:build  # installers for Windows / macOS
```

`bun run desktop:*` requires a local Rust toolchain and the platform WebView, so run
those on Windows or macOS, not in a headless container.

## Checks

```bash
bun run typecheck
bun run test
bun run build
```

## Next phases

1. Connect a real instance-segmentation runtime (local GPU or service) and mask tracking.
2. Validate FFmpeg sidecars, source codecs and installers on physical Windows/macOS devices.
3. Local cache of frames and masks plus background job progress in the status bar.
4. Full drawing toolset and Tactical Decks shared with the web platform.

## Current production-core status

Videos and projects stay on the computer. Account sign-in uses the existing TeamCore account; no footage/scene upload is enabled. Drawings autosave per source in the app cache. Native sequence ranges autosave on this computer per account; browser-preview ranges are session-only.

The Export panel trims and orders local ranges from multiple sources, renders each video frame and its annotation/foreground composite with exact 60 fps timestamps, then uses bundled FFmpeg to normalize H.264/AAC segments and join one 16:9 MP4 at 1080p60 (or 720p60). FFmpeg extracts the original audio with the same start/end trims. Keep the app visible during rendering; native GPU performance and all source codecs are not certified. lower-rate footage remains lower temporal detail. 3D camera calibration/model rendering is not implemented in this desktop editor.

Windows and macOS workflows build native installers on their corresponding GitHub runners. They are unsigned and not notarized; Windows unknown-publisher and macOS Gatekeeper warnings remain. These workflows have not been run or the installers tested here. FFmpeg sidecar dependencies must be packaged and native builds verified before distributing a production release. No `.exe` or `.dmg` artifact is supplied yet.

For local native build, install FFmpeg/ffprobe on the build machine, run `bun run prepare:ffmpeg`, then `bun run desktop:build`. End-user packaging is intended to include those sidecars, not require a separate FFmpeg install.

Verification: 38 desktop tests passed and the desktop frontend built. Chromium exercised local video loading, sequence order/removal and GPU alpha behaviour with mocked sign-in (not real account verification). A two-second frame-by-frame export was converted with FFmpeg and probed as 1920×1080 H.264 at 60 fps plus audible AAC. Native Tauri execution, real account permission checks, signed installers, and physical-device performance are not verified.
