# Tagging Workspace — Pro Pitch Visuals, Safe Coordinates, Video-First Layout

Goal: make the tagging pitch look and behave like professional analyst tools (Wyscout / Hudl / SportsCode), make tagging faster now that video is always inside the system, and close the basic tooling gaps. No tagged data, coordinates, taxonomy, or calculations change.

## 0. Absolute safety rule for existing tagged data

- Stored coordinates stay exactly as they are: the 0–100 x/y space, the meaning of each axis, and the saved `attack_direction` are untouched.
- The pitch keeps the same coordinate mapping it uses today (0–100 across, 0–100 down). Only the drawing of lines and arrows changes; a point saved at x=63, y=41 lands at the same relative spot on the pitch before and after.
- Correct proportions are achieved by fitting the drawing area to a 3:2 box and drawing markings at true relative positions — not by rescaling or re-projecting event coordinates.
- Direction handling, half-time mirroring, and all analysis engines are not modified.
- A regression test asserts that a fixed set of stored points render at the same relative positions as before.

## 1. Pitch drawing quality (the main complaint)

Current pitch has only 8 stretched lines and a heavy gradient.

- Complete markings drawn at true relative positions: penalty spots, centre spot, penalty arcs (D), corner arcs, goal frames.
- Circles and arcs drawn so they are not squashed by the stretched viewBox.
- Cleaner surface: flat professional turf tone with subtle mow bands, thin low-contrast lines.
- Optional light zone grid (thirds + 5 channels) toggle, drawn under events.

## 2. Event arrow style (thin, sharp, broadcast-like)

- Halve arrow stroke widths; pass / cross / long ball / dribble differ by pattern and colour, not thickness.
- Replace the hand-built V arrowhead with a small sharp arrowhead sized proportionally to the line.
- Tiny start dot instead of a ring; highlight uses a thin halo, not a thickness jump.
- Icon markers get a consistent size and soft dark outline for readability.
- Hovered / selected events draw above the rest so busy pitches stay readable.

## 3. Faster tagging interaction

- Drag to draw: press start, drag, release end — one gesture with a live preview arrow. Click-click stays supported.
- Esc / right-click cancels the in-progress point; Backspace clears the last placed point.
- Live cursor readout: pitch zone name + coordinates while hovering.
- Zoom / pan on the pitch for dense areas like the penalty box, with the pitch snapping back to full view on reset.
- Snap end point onto lineup player markers, so passes land on real receiver positions.
- "Last event" mini card under the pitch: undo, edit, or re-place in one click.

## 4. Video-first workspace layout

Now that video is always imported into the system (file or URL), the workspace is arranged for an analyst working from the clip:

- Default analyst layout: video large on the left, pitch to its right at a size that stays fully visible, event palette under the video, live event feed on the right.
- Video and pitch stay side by side without scrolling on a normal laptop screen; the event feed and possession panel become the collapsible column.
- A compact "Video + Pitch focus" mode hides secondary panels for pure tagging speed.
- Mobile/tablet: video on top, pitch below, palette as a sticky bottom bar.
- Existing layout customization, panel presets, keyboard shortcuts, autosave, offline outbox, possession panel, and video sync all keep working.

## 5. Verification

- No tagged event, coordinate, event type, outcome, or analytical function is modified.
- Coordinate-stability test plus full test suite, typecheck, and production build.
- Visual check in the preview on an existing match: markers and arrows must sit exactly where they sat before.

## Technical notes

- `pitch-canvas.tsx`: keep the 0–100 viewBox and existing pick math; add full markings with aspect-corrected arcs, zone grid, pointer drag handling, cursor readout, zoom/pan transform layer.
- `event-glyph.tsx`: marker-based arrowheads, halved stroke widths, ordered rendering, small start dot.
- `event-renderer.ts`: retune `strokeWidth` per glyph kind (pattern-differentiated, not weight-differentiated).
- `tagging-workspace.tsx` + `layout/`: new default analyst layout preset and focus mode; wire drag/cancel/snap callbacks and the last-event card. No store schema, persistence, or server-function changes.
- Visualization maps keep their own pitch component; unifying them is out of scope here.
