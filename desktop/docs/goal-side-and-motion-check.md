# Goal-side footage and visualization verification — 2 January 2027

## Scope and environment
Incremental continuation of reference-upgrade step 3. Local-only processing of Mohamed's ULINZI STARS Long Ball clip, 5.058003s, 1920×1080 H.264, 50fps progressive, AAC. Chromium Desktop Studio on Linux. No footage upload, installer, GitHub workflow or native Windows acceptance.

## Goal-side reading
At 3.8s the analyst workflow dragged the visible front corners of the goal area and penalty area, selecting Left goal. Four pins yielded a solved fit. The grid, graphic placement, saved reading and chroma reopened successfully. Grass alpha 0; sampled red/white shirts and dark head alpha 255. Settings changed the matte while paused; five source moments produced distinct GPU foreground pictures.

Important limitation: the unused penalty arc did not fully coincide with the projected arc. An additional apex-pin experiment failed the solver's exact-fit gate and remained approximate. It was NOT adopted as an accurate reading. The four-point status is a mathematical fit, not independent proof of metre accuracy. Pitch panel now explicitly asks users to verify an unused marking and not rely on metres when it disagrees. No automatic camera following or lens-distortion correction was added. Tiny edges, brown turf and grass-coloured kits still limit colour keying; opaque shirt samples do not prove whole-player accuracy.

## Corrections
- Spotlight darkness cutouts now consume the identical pixel-centred motion transform as their visible graphics, in editor and offscreen export. Translation, scaling and rotation no longer move the light without its hole. One pure regression test checks the rotated centre; an actual renderer comparison of a moved cutout against a translated reference returned mean channel difference 0.
- The spotlight beam/pool no longer multiply group opacity twice. Its rim already applied it once. This retains a consistent fade instead of darkening the light more quickly than the graphic.
- Exported motion samples now follow requested output rates up to 60fps, retaining previous minimum rates and short repeating cycles. A 60fps looping-ring regression asserts 120 samples over two seconds and 1/60s spacing, not 30 repeated samples. This increases overlay preparation work; no speed improvement is claimed. Native source decoding is still sequential and original media is untouched.

## Verification
294 desktop tests passed. Desktop tsgo passed. Browser goal-side workflow and separate actual-renderer spotlight-cutout parity check passed. The full runExport browser/native bridge did not complete within the allocated check and was cancelled during overlay preparation, with no completed file. The cause was not established as an application bug; no processing-speed conclusion follows. No complete keyed native-runner export acceptance is claimed. A narrower real FFmpeg segment-planner export is checked separately.

## Remaining acceptance
Goal-side metre accuracy remains unaccepted because the independent arc disagrees. Automatic pitch following and player segmentation are not implemented. Windows/WebView2 installed-app playback, GPU behavior, long-session resource measurements and native export speed require a Windows device and installer trial. No claim of Metrica-equivalent graphics, comprehensive Phase 6 acceptance or completed installer is made.

## Windows device checklist (not executed here)
1. Open an independently named project, import the Long Ball clip, pause at 3.8s and choose Left goal.
2. Drag goal-area and penalty-area corners onto visible painted corners. Inspect the unused arc; if it disagrees, keep the view as perspective guidance and do not treat distances as verified.
3. Add Animated ring, Player spotlight, a text label and a one-second Freeze Frame. Set the spotlight's Motion x key from 0 to 8 percent over a second, then inspect the darkened background opening while the element moves.
4. Enable Pitch isolation. Change removal and softness without stepping the frame; compare boots, white/red shirts, ball and turf patches. Save, quit, reopen and verify every object, pause and setting.
5. Export the whole clip at 1080p60. Compare the player foreground, lighting opening, ring motion, freeze start/end, audio before/after the silent freeze and actual output duration. Check a second project does not overwrite it.
6. Repeat with rapid seeking and a longer original clip. Record measured preparation/export time and peak resource usage on that device; no sandbox timings should be interpreted as its benchmark.

Additional actual-renderer fade check: beam pixel alpha 46 at full opacity and 21 at half opacity (previous double-multiplication removed). Playback check exercised Play/Pause and five seeks, with five distinct source pictures and time drift under 0.03s; this does not establish Windows playback quality.

## Narrower actual FFmpeg output
Used the application segmentArgs planner with real original footage, 60fps ring PNG cycle, a still top layer, sequential playback segments and a one-second held frame. Joined output probed as H.264 1920×1080, 60/1fps, audio present, 6.021333s (5s source plus 1s pause and container/audio rounding). This test does NOT include native keyed compositing or changing spotlight property motion; those remain unaccepted end to end. Export frame at 4.2s inspected separately.
