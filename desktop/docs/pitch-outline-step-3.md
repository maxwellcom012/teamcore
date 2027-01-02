# Reference upgrade — step 3, part 1: pitch reading by dragging the outline

## What changed
- `src/editor/pitch-calibration.ts`: dragged-outline readings (`pins` + `base` on `PitchCalibration`), starting outlines for four camera choices, square handles (`outlineHandles`), grabbing (`snapToMarkings`), drag steps (`dragPin`/`settle`), and exactness rules. Older landmark/corner readings keep their solver and open as handles (`asPinReading`).
- `src/editor/editor-stage.tsx`: the outline, its handles and pins on the video; press-drag-release; double-click removes a point.
- `src/ui/pitch-panel.tsx`: camera choice, live status, Apply / Undo point / Start again / Cancel.

## Rules
- A handle fixes an exact spot; a pin along a straight line fixes that line only. Curves are moved by their handles.
- Exact (metres shown) needs eight fixed coordinates, every pin back on its marking, real grass area around the pins, and stability under a two-pixel nudge. Anything else is "placed by eye": perspective for graphics, no stated distance.

## Evidence (sandbox, Chromium, local Byron clip 1920×1080/50 fps; not the installed Windows app)
- Top, bottom and right of the centre circle, the halfway/touchline corner, then the touchline and halfway line dragged: status "Pitch read exactly · 6 points"; outline on the painted halfway line, touchline and circle; ring drawn in perspective; reading and ring reopen after save; Adjust reopens the points.
- Three handles on the halfway line plus one beside it correctly stay "by eye" until the touchline is added.
- 291 desktop tests (11 for this reading), tsgo clean.

## Rejected during this step
- Free sliding along the circle and a seven-number camera solver: both collapsed the outline on the real clip.

## Limits
- Lower-left of the circle sits a few pixels inside the painted one on this clip (left handle is outside the picture; lens distortion is not modelled).
- No automatic detection and no following of a moving camera.
