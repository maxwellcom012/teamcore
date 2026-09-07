# Tagging Workspace — Pitch Visual Upgrade + Missing Essentials

Goal: make the tagging pitch look and behave like professional analyst tools (Wyscout / Hudl / SportsCode), and close the basic tooling gaps found in the current workspace. No change to tagged data, taxonomy, or calculations.

## 1. Pitch drawing quality (the main complaint)

Current pitch is a stretched 3:2 box with only 8 lines, and event arrows are drawn thick and uniform.

Fixes:
- Real pitch proportions (105 x 68) with correct scaling instead of stretching, so circles stay circles and boxes stay square.
- Complete markings: penalty spots, centre spot, penalty arcs (D), corner arcs, goal frames behind each line.
- Cleaner surface: flat professional turf tone with subtle mow bands, thin low-contrast lines, no heavy gradient.
- Optional light zone grid (thirds + 5 channels) that can be toggled, drawn under events.

## 2. Event arrow style (thin, tapered, broadcast-like)

- Reduce all arrow stroke widths roughly by half and normalise them so pass / cross / long ball / dribble differ by pattern and colour, not by thickness.
- Replace the current hand-built V arrowhead with a small, sharp SVG marker head sized to the line, so heads stay proportional at any zoom.
- Start point becomes a tiny 0.6-radius dot instead of a ring; end keeps the arrow head only.
- Highlighted event: thin halo + slight opacity lift, no thickness jump.
- Icon markers get a consistent size scale and a soft dark outline so they stay readable over light turf.
- Selected / hovered events render above others (draw-order pass), so a busy pitch is still readable.

## 3. Missing essentials in the tagging interaction

- Drag to draw: press on start, drag, release on end — one gesture instead of two clicks, with a live preview arrow. Click-click stays supported.
- Right-click or Esc cancels the in-progress point, Backspace clears the last placed point.
- Live cursor readout: pitch zone name + coordinates while hovering, so placement is verifiable.
- Pitch zoom/pan (scroll to zoom, drag with space or middle button) for dense areas like the penalty box.
- Snap helpers: hold Shift to snap the end point to a straight line, and snapping onto lineup player markers so passes land on real receiver positions.
- "Last event" mini card with one-click undo / edit / re-place, directly under the pitch.

## 4. Verification

- No tagged event, event type, outcome, coordinate, or analytical function is modified.
- Existing keyboard shortcuts, autosave, offline outbox, possession panel, and video sync stay unchanged.
- Run the full test suite, typecheck, and a production build; visually confirm arrows, pitch geometry, and drag-tagging in the preview.

## Technical notes

- `pitch-canvas.tsx`: replace `preserveAspectRatio="none"` with a true 105x68 viewBox, add markings, zone grid layer, pointer-event drag handling, cursor readout, zoom/pan transform.
- `event-glyph.tsx`: `<marker>`-based arrowheads, halved stroke widths, ordered rendering, small start dot.
- `event-renderer.ts`: retune `strokeWidth` values per glyph kind (pattern-differentiated, not weight-differentiated).
- `tagging-workspace.tsx`: wire drag/cancel/snap callbacks, last-event card, zone grid toggle; no store or persistence changes.
- Visualization maps keep their own pitch component; optionally reuse the new markings later, out of scope here.
