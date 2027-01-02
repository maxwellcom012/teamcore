# Second real-footage check — pitch reading, chroma and graphics

## Input and environment
Mohamed's MARA SUGAR goal-kick clip: 9.247120 seconds, H.264 1920×1080, 50 fps, progressive, AAC. Read locally only; no cloud/media-service upload. Chromium at the Desktop Studio development server on Linux, not installed Windows/WebView2.

## Exercised
- At four seconds, dragged the upper/lower centre-circle intersections, left circle extremity, halfway/touchline intersection and far touchline. Five pins produced a solved reading; inspected the blue outline against the painted lines. The other side of the circle is outside the frame, so this is not independently certified metre accuracy.
- Drew a ground ellipse, enabled isolation, inspected the actual GPU foreground and combined preview. Sampled full-resolution alpha: grass 0, red shirt 255, white shirt 255, dark head 255. These are specific samples, not whole-player accuracy measurements.
- Changed removal and softness on a paused frame and checked actual canvas pixels change without stepping the video.
- Saved, reopened and returned to the calibrated moment: reading, graphics and chroma controls restored. Reopening starts at time zero; a moment-specific reading correctly does not apply until returning to that moment.
- Obtained five distinct GPU foreground pictures at 0/2/4/6/8 seconds across the camera pan. This checks foreground updates, not pitch tracking.
- Began graphics assessment: placed a spotlight and animated ring, rendered full-HD ground/top PNGs through the shared renderer, inspected a one-second H.264 1920×1080/60fps FFmpeg still composite. This deliberately uses a still frame and is not a test of animated export, source audio, Windows encoding speed or installed-app export.

## Changes
- Editor foreground refresh now depends on chroma settings as well as video frame, so sliders and rereading work while paused without replacing the GPU provider each time.
- Restore a saved colour histogram to Float32Array before reuse. Reject incomplete/nonfinite/negative histograms. JSON historically stores typed arrays as indexed objects.
- A failed pitch sample no longer switches isolation on with an unrelated generic/previous model. The explanation now describes colour-based limitations rather than promising all body parts are retained.
- Added two regression tests for saved colour-table fidelity and corrupt reading rejection. All 293 desktop tests and desktop tsgo pass.

## Still open
- The goal itself and its goal line are outside this clip. Goal-side validation needs a clear goal/box view; do not infer success from the filename or the left-camera preset.
- Grass-coloured kits, thin edges, small balls and brown grass may still be misclassified. Observed edges are not pixel-perfect. No player segmentation or automatic camera tracking added.
- The spotlight and ring were assessed, not redesigned in this change. Complete material upgrade and full animated export checks remain unfinished.
- No GitHub workflow/sync, installer or native Windows acceptance performed.