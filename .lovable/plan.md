# Video Telestration Studio — Tactical Drawing & Meeting Mode

Drawing and annotation directly on match video inside TeamCore, plus a full-screen
presentation mode for tactical meetings. Works on Windows and macOS through the
existing app (no separate install), keyboard-shortcut driven.

## What the user gets

1. **Draw on any clip.** Open any tagged event's video, pause, and draw on the frame:
   - Player spotlight (glow ring under a player)
   - Arrows: pass, straight run, curved run, dashed off-ball movement
   - Zones: rectangles, free polygons, shaded space between lines
   - Tactical lines: connect defenders/midfielders, show line distance
   - Offside line aligned with the pitch perspective
   - Free-hand pen, text labels, small on-screen counters (e.g. "regain: 4s")
2. **Freeze frame.** Hold the frame for a chosen duration while the drawing shows,
   then the drawing clears and the clip continues.
3. **Saved annotations.** Every drawing is stored against the event and minute, so
   reopening the clip restores it. Author and time are recorded.
4. **Snapshot export.** Export the annotated frame as a high-resolution image for
   reports and PDF sections.
5. **Tactical Meeting Mode.** Build an ordered deck of annotated clips, then present
   full screen with arrow-key / remote navigation, clip title and coach note per slide.

## Scope boundaries (honest limits)

- No automatic AI player tracking or 3D camera calibration. Drawings are placed on
  keyframes: freeze-frame drawing, plus optional two-keyframe move for a simple follow.
- No video re-encoding of drawings into a new MP4 in phase 1. Sharing is by snapshot
  image and by presenting the deck live. Burned-in MP4 export is a later phase.
- Nothing invents data: annotations are drawings, never new events or statistics.

## Technical plan

### Data

New tables (RLS + GRANTs, club-scoped like existing match data):

- `match_annotations` — `id`, `match_id`, `event_id` (nullable), `half`,
  `video_time_ms`, `shapes` (jsonb), `note`, `created_by`, `created_at`, `updated_at`,
  `deleted_at`. One row per annotated frame.
- `tactical_decks` — `id`, `club_id`, `title`, `created_by`, timestamps, `deleted_at`.
- `tactical_deck_slides` — `id`, `deck_id`, `order_index`, `match_id`, `event_id`,
  `annotation_id` (nullable), `note`, `freeze_ms`.

Policies: read for authenticated members of the club; write for analyst/coach roles
via the existing `has_role` function. Soft delete only — no destructive edits.

### Drawing engine

- `src/lib/telestration/shapes.ts` — shape model (typed union: spotlight, arrow,
  curved-arrow, polygon, rect, line-group, offside-line, pen, text, counter), all
  coordinates normalized 0–1 against the video frame so they scale at any size.
- `src/lib/telestration/render.ts` — pure canvas renderer used by both the live
  editor, the presentation view and snapshot export (single source of drawing truth).
- `src/lib/telestration/hit-test.ts` — selection, move, resize, delete.

### UI

- `src/components/telestration/telestration-canvas.tsx` — canvas overlay sized to the
  video element, pointer handling, undo/redo stack.
- `src/components/telestration/tool-palette.tsx` — tool buttons, colour, thickness,
  keyboard shortcuts (`A` arrow, `S` spotlight, `Z` zone, `L` line, `O` offside,
  `T` text, `P` pen, `Esc` deselect, `Cmd/Ctrl+Z` undo).
- `src/components/telestration/freeze-controls.tsx` — freeze duration, slow motion,
  frame step (`,` / `.`).
- Integrated into the existing clip player overlay used by Tagging, Visualization and
  Player Analysis — reusing `requestVideoPlayback` / `seekVideo` so playback rules stay
  identical everywhere.
- `src/components/telestration/deck-presenter.tsx` — full-screen deck playback.
- New route `src/routes/_authenticated/meetings.tsx` (deck list + builder) and
  `meetings.$id.present.tsx` (presentation). Each gets its own head metadata.

### Server

- `src/lib/telestration.functions.ts` — `saveAnnotation`, `listAnnotations`,
  `deleteAnnotation`, `saveDeck`, `listDecks`, `getDeck`, all with
  `requireSupabaseAuth` and Zod validation. Loaders only under `_authenticated`.

### Export

- Snapshot: draw the paused video frame plus shapes onto an offscreen canvas and
  download as PNG; reuse for PDF report sections through the existing
  `src/lib/pdf-design` helpers.

### Permissions

Telestration and Meeting Mode become an optional module in the existing module
settings, so clubs can enable them per role like the other modules.

### Verification

Typecheck, full test suite, production build, plus new unit tests for the shape model,
hit-testing and snapshot rendering, and a Playwright pass drawing on a real KCB clip.

## Suggested delivery order

1. Shape model + renderer + canvas editor on the existing clip player (drawing works, saved).
2. Snapshot export and annotation history.
3. Decks + full-screen Meeting Mode.
4. Module permission toggle and report integration.
