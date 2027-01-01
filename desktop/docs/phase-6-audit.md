# Phase 6 — graphics architecture audit and integration plan

## Confirmed architecture
- `telestration-engine.ts`: normalized picture coordinates, box/point/curve objects, three composite layers, identity, lock/hide, frame ranges, hold offsets and manual follow keys.
- `document.ts`: external editor store with scene snapshots and gesture transactions; existing creation, duplication, deletion, transform and ordering use it.
- `editor-stage.tsx`, `broadcast-shapes.tsx`, `materials.ts`: Konva nodes, ground/player/top composite, calibrated pitch geometry and application-defined rings/arrows/lights. Existing motion was entrance steps plus short repeating materials, not persistent property keyframes.
- `timing.ts`, `hold.ts`: source-frame to presentation-time mapping with Pause Blocks; manual player-follow points. Existing hold playback supplies elapsed seconds while video is paused.
- `scene-persistence.ts`: local scene JSON and autosave; older graphics contain no animation definition.
- Phase 5 `TimelineDocument`/`TimelineStore`: library, marker/playlist/track settings and data history. Graphics remain authoritative in `EditorStore`; coding timeline already edits each graphic's source range.
- `offscreen-render.tsx`, `export-runner.ts`, `native-export.ts`: same annotation nodes offscreen, local PNG sequences into native FFmpeg, repeating cycles, source clips/holds, output ffprobe.
- Phase 3 manager: preview update rate and shared resource admission. No new durable job queue is necessary for motion.

## Extend, do not replace
Keep Konva, existing geometry/materials, editor history, video engine, timeline, hold mapping and native export. Add a pure motion definition/evaluation module; optional motion data on existing graphics; one frozen-frame preview clock; contextual inspector and an animation sublane in the existing coding timeline. User presets live in a local user-scoped document. Add group ids without nesting or flattening object properties.

## Integration plan
1. Add versioned effects/property keyframes, easing and preset definitions; validate saved data without resetting old graphics.
2. Route editor and offscreen rendering through the same evaluator and normalized centre transform.
3. Add preset/effect/key editing and independent frozen-picture preview without advancing the video engine.
4. Extend current object management and coding timeline with groups, clipboard, key diamonds and effect ranges; continue using EditorStore transactions.
5. Teach native export to distinguish still/repeating/changing motion. Render changing intervals sequentially, repeating intervals once, and never seek the editor to capture frames.
6. Verify pure rules, UI interaction, actual synthetic exported samples and multiple resolutions; explicitly leave installed Windows and real-football checks pending when unavailable.

## Risks and limits to verify
- Different clocks must not double-count Pause Blocks.
- Layer splitting and spotlight dimming must use consistent positions/opacity.
- Editing a transform while an animated pose is visible can distort base geometry; constrain editing to the resting pose.
- Arbitrary non-repeating/keyframed stretches cost more drawing/disk space than two-second loops; do not claim constant export cost for them.
- This iteration must disclose library targets not genuinely implemented rather than show placeholder tools.
- No native Windows execution is available in this Linux sandbox. No equivalence to a competing product is asserted.
