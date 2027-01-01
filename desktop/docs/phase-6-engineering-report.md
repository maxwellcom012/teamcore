# TeamCore Desktop Studio — Phase 6 engineering report

Implementation revision: `3841c540154a70b82fead676e4886dd423ff5b79`.

## Acceptance summary
A reusable motion engine is implemented inside the existing desktop architecture. Phase 6 is **partially implemented, not fully accepted**. There is no assertion of parity with another professional product or of native Windows validation. This report distinguishes working code, automated coverage, synthetic output inspection and unverified native behavior.

## 1. Existing graphics architecture audit
See `phase-6-audit.md`. Existing Konva nodes, broadcast materials, normalized box/point/curve geometry, editor scene history, presentation timing, local scene storage, video engine, coding timeline and FFmpeg export were retained. The previous animation consisted of stepped entrances and repeating material cycles, without persistent property keyframes.

## 2. New graphics architecture — implemented
`src/core/motion` contains versioned effects, property tracks, easing, evaluation and presets. Optional `Annotation.motion` is saved in the existing scene. `editor/motion.ts` connects scene presentation time with the evaluator; `AnnotationNode` applies a centre-based transform and style multipliers. The same node and evaluator are used offscreen for export. No parallel drawing framework, video engine, durable queue or export pipeline was introduced.

## 3. Annotation library — partially implemented
The grouped Library menu creates real existing tools with application-defined appearance and optional motion: rings, double rings, lights, markers, arrows, curves, line styles, passing lanes, formation/defensive lines, rectangles, ellipses, polygons, zones, manual outlines, closed freeform regions, text, numbered labels, captions and movement paths. Each entry supplies a real tool, editable style and exportable geometry; tests instantiate every offered entry.

Circle entries currently require dragging a square box; they do not constrain the drawing to a mathematical circle. Callouts use labels rather than a leader-line object. Overlap/underlap and multi-step movements can be authored with existing curves, groups and timings, but dedicated sequence-authoring tools for those targets are **not implemented**. No automatic tactical positions, intentions or AI annotation generation exists.

## 4. Animation engine — implemented with limits
Effects: pulse, double pulse, scale in/out, fade in/out, draw on/off, rotation, movement, highlight and emphasis. Configurable delay, duration, repeat (0 = continuous), reverse and ping-pong. Easing: linear, cubic ease in/out/in-out, smooth and custom cubic Bézier. Evaluation is deterministic and independent of React timer state.

Drawing progression is contextual; not every geometry has a perimeter draw-on implementation. Rings and arrows are reference implementations. Motion export is sampled at 30 fps; this is not a claim of 60-fps graphic motion.

## 5. Keyframe architecture — implemented
Persistent property-specific keys for displacement X/Y, scale X/Y, rotation, opacity, stroke multiplier, fill multiplier, drawing progress, colour and stepped visibility. Add, edit, move, duplicate, delete, interpolation and previous/next navigation. Two scale keys can describe 70% to 110%. Path progression interpolates by arc length along an explicit copied analyst-drawn line/curve. Path data is persisted; no tracking or tactical inference is performed.

## 6. Graphics timeline integration — partially implemented
The existing coding timeline retains graphic ranges and now shows the selected object's effect ranges/key diamonds in a sublane using the object's local presentation clock. Effect movement/trim and key movement write through EditorStore gesture history; graphic visibility remains source-frame/hold based. TimelineDocument/TimelineStore are preserved rather than becoming a second graphics store.

The sublane is not a full multi-object animation sequencer. Effect bars use two visual rows, so complex effect stacks can overlap. Range selection, bulk key editing and a separate named animation-sequence clipboard are not implemented.

## 7. Animation presets — implemented
Built-in reusable effect definitions for ring focus/pulse/double pulse/scale emphasis/fade/draw/reveal/highlight, directional and running arrows, zone/space emphasis and text reveals. Apply, edit parameters, restore applied defaults, copy/paste motion, duplicate presets, save user presets and delete user presets. Defaults cannot be deleted. User presets live in user-scoped local storage through the existing shell key-value store, reusable across projects.

## 8. Graphics inspector — implemented with limits
Contextual effect/property choices, timing, intensity, easing, repeat/direction, movement offsets, turns, key values and navigation. Appearance retains the existing controls and adds box width/height/rotation. Locked graphics cannot be edited through the motion inspector. Custom Bézier points are exposed for effects; key interpolation can choose Bézier but does not expose per-key control-point editing.

## 9. Layers and object management — implemented
Selection/multiselection, group/ungroup, lock/hide, rename, reorder, duplicate, copy/paste and deletion use the existing scene. Groups retain individual identities/properties; duplicate/paste generate new identities and group ids. Group selection expands members; Alt can select one member. Shortcuts are catalogued centrally: Ctrl+C/V, Ctrl+G, Ctrl+Shift+G, Alt+P.

There is no independent group-transform animation track. Applying a preset to a selection applies a fresh motion copy per object rather than inventing coordinated tactical movement.

## 10. Rendering quality — partially validated
Normalized geometry and a fixed 1280-wide stroke reference preserve proportions across window/output sizes. Existing calibrated geometry, arrowheads, light materials and composite order are reused. Ring draw-on now sweeps its band around the player instead of merely scaling a complete circle. Exact motion opacity is separate from drawing progression.

Synthetic frames were visually inspected at two resolutions. That does not establish broadcast quality over real football footage, occlusion quality, all aspect ratios, all calibrated motion or competitor parity. Selected stopped objects display resting geometry for safe editing; preview/playback/export display evaluated animation.

## 11. Pause Blocks — implemented, synthetic verification
Existing presentation timing inserts holds into source time. The shared preview clock can animate a frozen picture without advancing the video engine. It stops when the source frame changes or video starts playing. Normal Pause Block playback retains the existing hold clock.

A browser integration check exercised the real video element and confirmed unchanged video time while graphic preview advanced. An automated export test covers sequential property-key animation inside a hold, not a looped still.

## 12. Export integration — implemented, synthetic verification
Existing native runner distinguishes still/repeating/changing stretches. Repeating motions use one offscreen cycle when their periods/sample grid align; keyframed/non-repeating motion renders sequential PNGs across its changing interval. FFmpeg uses original footage, existing holds and composite layering. Completed outputs are probed before success.

Earlier this request, the actual runner produced 640×360 and 1280×720 synthetic source-video exports with a 2-second hold, H.264/AAC, 30 fps and 6.021333-second container duration. Extracted output frames were inspected and showed the source picture frozen while arrows/rings changed. Final ring refinements were separately rendered through the shared offscreen renderer and locally encoded into two-second demonstration videos. These are synthetic tests, not installed-app tests.

## 13. Performance measurements — limited evidence
A Chromium measurement evaluated one pulse definition for 100 objects across 1,000 times: 100,000 evaluations in **41.4 ms** in this sandbox. This measures pure numerical evaluation only, not full Konva redraw, CPU/GPU usage, Windows responsiveness or real-match playback.

Earlier synthetic full-run exports took 12.609 s at 640×360 and 18.768 s at 1280×720 for about 6 s of output. These are sandbox synthetic measurements before the final ring refinement, not guarantees or target-device benchmarks. Arbitrary long non-repeating motion increases PNG disk usage and render time; loop optimization does not make every export constant-cost.

Preview notifications are capped through the Phase 3 preview rate. No new proxy queue exists. Dedicated animation/background resource admission and measured complex-scene rendering remain incomplete.

## 14. Compatibility and migration — implemented
Motion is optional/versioned. Older scenes without it remain valid graphics. Saved malformed/unknown motion is ignored without deleting the graphic. Manual follow keys, ranges, hold offsets and scene identities remain. New keys/groups/presets are serialized as local project data. Real old project fixtures on Windows were not exercised.

## 15. Test results
- Desktop: **253/253 tests**, 29 files, including motion, path, keyframes, presets, history, group/copy identity, legacy restore, frozen clock, export holds and existing regression suites.
- Desktop TypeScript: `tsgo --noEmit` passed.
- Production Vite bundle passed; existing large-chunk/dynamic-import warnings remain.
- Root platform build log: build OK after changes; unrelated web code was not changed.
- Chromium: six inspector/library/frozen-picture interaction checks passed before final refinements; full runner exports were also exercised. Final shared renderer generated 60 frames per resolution and passed numerical benchmark without page errors.
- Rust: no Rust code changed in this phase; Rust checks were not re-run. No native Windows test was run.

Tests are not equivalent to all thirty acceptance scenarios. Full-screen/proxy-switch motion parity, real-match complex-scene responsiveness, long-session recovery and installed-app export are not accepted from these results.

## 16. Samples and screenshots
Delivered `TeamCore_Phase6_Motion_Demo_720p.mp4`: real H.264, 1280×720, 30 fps, exactly 2 seconds, synthetic green background, shared offscreen application renderer. It is not match footage or an installer. `TeamCore_Phase6_Motion_Frames.png` shows four inspected moments of ring draw-on, pulse and arrow progression. These samples were generated immediately before a final zero-progression visibility guard; the guard removes the tiny start-frame remnant visible in the first image.

## 17. Windows validation — not performed
No Windows runner build, installer, WebView2 execution, FFmpeg sidecar packaging check or real-device measurement was performed for Phase 6. Earlier phase installer evidence cannot validate this revision. macOS validation remains deferred. No manual GitHub push or installer workflow was requested by the agent; repository saving may synchronize through the platform.

## 18. Known limitations
See partial statuses above: complex effect-row overlap, no grouped animation transform, selected resting editing view, 30-fps motion sampling, no dedicated overlap/underlap/multi-step sequence tool, per-key Bézier parameter UI absent, no dedicated animation task resource admission, no native/real-football acceptance. Spotlight dim-hole geometry still does not follow every arbitrary animation transform, so motion involving spotlight translation/scale needs further composite validation.

## 19. Remaining work and practical acceptance checklist
Phase 6 remains open; do not begin Phase 7.
1. Test this exact revision in the packaged Windows app with a copied real match recording, Original and Proxy, resize/fullscreen and seeks.
2. Author a frozen explanation with a ring reveal/pulse, a draw-on curve and a delayed caption; inspect an exported sequence and verify held-frame duration and sound continuity.
3. Test path keys, many objects, layers/groups, undo/redo, save/reopen and legacy projects.
4. Complete the missing dedicated sequence and animation-range controls and composite spotlight-transform parity before claiming the entire specification.
5. Measure full redraw, disk/cache use and background resource behavior on the target hardware, including long animated exports.

## 20. Exact implementation SHA and affected modules
`3841c540154a70b82fead676e4886dd423ff5b79` is the final implementation revision; this report is a later documentation change.

New motion modules: `core/motion/{easing,model,evaluate,presets}.ts`; editor integration: `editor/{motion,motion-preview,motion-panel,library}`; timeline sublane: `ui/motion-lane.tsx`. Existing scene contracts, document/history, scene loading, editor stage/broadcast shapes, panels, coding timeline, Studio wiring, export runner/planner, shortcuts and styles were extended. Tests: `motion.test.ts`, `motion-export.test.ts`. Audit/report and roadmap were added/updated. No cloud, AI model, native processing architecture or Phase 7 functionality was introduced.
