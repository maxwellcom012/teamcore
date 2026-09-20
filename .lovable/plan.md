# Professional Player Occlusion for Video Telestration

Upgrade only the existing telestration and clip-player surfaces. Preserve the current video player, event timing, annotation/deck persistence, permissions, keyboard controls, and Homography calibration.

## Audit findings

- `src/lib/telestration/segmentation.ts` is not instance segmentation. It infers foreground from local colour/background differences and pitch-surface heuristics, then produces one combined mask. This is why distant players, green kits, overlapping bodies, limbs, and changing backgrounds remain unreliable.
- `src/lib/telestration/mask-controller.ts` samples frames and caches a single alpha canvas. It has no individual instances, tracking IDs, temporal propagation, or saved corrections.
- `src/workers/segmentation.worker.ts` only runs the classical colour/background algorithm away from the main screen.
- `src/lib/telestration/render.ts` has the right beginning of a layered renderer, but currently makes holes in the drawing canvas rather than managing player instances and their foreground pixels as a first-class layer.
- `src/components/telestration/telestration-canvas.tsx` merges every automatic/manual mask into one canvas. Manual masking is polygon-only; there is no player selection, add/subtract/refine brush, expansion, feather control, or propagation.
- `src/components/telestration/telestration-layer.tsx` owns annotation state, player-mask controls, snapshot export, frame stepping, and save/load. Freeze duration is fixed at three seconds and the shape layer cannot be changed from the interface.
- `src/components/telestration/tool-palette.tsx` offers only clear-all; selected-item deletion depends on hit-testing, which does not correctly cover all filled/point/freehand/manual-mask tools.
- `src/components/matches/maps/video/clip-player-overlay.tsx` is the shared popup and has no full-window workspace mode.
- Homography remains isolated in `src/lib/telestration/homography.ts` and `perspective-calibrator.tsx`; it will be preserved.
- Tactical Deck playback in `deck-presenter.tsx` currently has no player-mask pipeline, so saved presentation playback cannot reproduce automatic occlusion.
- Snapshot export already shares the drawing renderer, but must consume the same timestamped instance-mask composite as the viewer.

## What will be built

### 1. Replace the fake automatic isolation path

- Remove the colour/background segmentation algorithm and its claims from the active pipeline.
- Introduce a provider-neutral `PlayerSegmentationProvider` contract that returns multiple instances per timestamp: `trackingId`, confidence, bounding box, encoded soft mask, and frame dimensions.
- Add a dedicated `/api/public/player-segmentation` contract for a future professional inference service. The endpoint will validate requests and authenticate the configured service; it will never expose video or mask data publicly without verification.
- Do not silently substitute chroma key when the provider is absent or fails. The interface will clearly enter Manual Mask mode.
- Keep automatic isolation disabled until a real model/service is configured; this avoids presenting heuristic output as professional segmentation.

### 2. Instance masks, tracking, and temporal state

- Replace the single-mask cache with timestamped per-player instances and stable tracking IDs.
- Add keyframe scheduling: cached masks first, propagated masks second, fresh segmentation only when paused or confidence drops.
- Add lightweight mask propagation between nearby frames using worker-based image motion estimation and explicit confidence decay; request fresh segmentation when confidence is below threshold.
- Cache nearby frames and cancel stale jobs so playback remains the first priority.
- Persist analyst-approved mask corrections inside the annotation JSON without changing match events or original video.

### 3. Professional manual correction

- Add Select Player, Add Mask, Subtract Mask, Refine, Feather, Expand, Shrink, and Track Player controls.
- Support brush strokes and polygons per tracking ID, with a visible selected-mask outline and confidence state.
- Save corrections at exact video timestamps and propagate them forward/backward over a bounded range.
- Show “Mask needs correction” when propagation confidence falls. Manual masks remain the guaranteed fallback.

### 4. True compositing and exports

Use one shared composition order everywhere:

```text
Video
Ground annotations projected through Homography
Selected player foreground pixels reconstructed from the source frame
Above-player annotations
Screen-space labels and editing UI
```

- Maintain explicit `behind_players`, `above_players`, and `screen_space` layers with an interface control for the selected drawing.
- Use soft masks with artifact cleanup, hole filling, temporal smoothing, feather, expand/shrink adjustments, and conservative body coverage.
- Use the exact same frame, masks, corrections, layer order, and timestamp for live display, Tactical Deck playback, and PNG export.

### 5. Drawing and editing reliability

- Keep existing tools and improve anti-aliased strokes, arrowheads, curves, dash patterns, fills, and opacity controls without changing saved legacy drawings.
- Correct hit-testing for circles, point markers, filled polygons, freehand drawings, measurements, manual masks, and projected shapes.
- Split erase behavior into Delete Selected and Clear All; both will cover every drawing and mask tool and remain undoable.
- Expose layer, opacity, fill opacity, line thickness, and dash controls for the selected drawing.
- Complete tactical keyframe fields with position, opacity, scale, rotation, start/end time, and synchronized playback.

### 6. Video workspace controls

- Add a full-window toggle to the shared event-video popup so the video, canvas, and tools use the available screen on desktop and mobile.
- Keep the browser Fullscreen API as an additional presentation option when allowed, with an in-app full-window fallback.
- Add exact paused timestamp and freeze-duration choices: 0.5, 1, 2, 3, and 5 seconds.

## Technical details

- New mask/provider types live under `src/lib/telestration/`; no new logic enters match events.
- Heavy frame work remains in Web Workers and uses `OffscreenCanvas` when available.
- Remote inference remains optional and must be configured with a private server-side secret. No URL or credential is embedded in client code.
- Existing `match_annotations.shapes` JSON remains backwards-compatible; mask tracks/corrections are added as optional records, avoiding destructive changes.
- Existing Homography, video synchronization, event links, Tactical Decks, permissions, and RLS remain intact.

## Verification

- Unit tests for instance decoding, mask refinement, temporal propagation, hit-testing, layer changes, clear-selected/clear-all, keyframe interpolation, and export composition.
- Browser tests on a real match frame: select 5–10 players, draw a large zone and crossing arrows, scrub both directions, and compare live and exported output.
- Test every drawing tool, both erasing modes, full-window mode, frame stepping, freeze durations, save/reload, Tactical Deck playback, and low-confidence/manual fallback.
- Run TypeScript checking, the complete test suite, production build, and inspect the final build/runtime logs.

## Honest limitation

Professional automatic isolation cannot be guaranteed by browser colour heuristics or a generic selfie model. This upgrade removes that false fallback and supplies the correct multi-instance provider interface plus a complete manual correction/tracking workflow. Automatic 20+ player isolation becomes production-ready only when a suitable football-trained instance-segmentation service is configured and validated against TeamCore match footage; until then, manual masks guarantee the final result.
