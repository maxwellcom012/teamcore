## Visualization Center v2 — UI/UX only

No changes to database, tagging, event model, analytics/intelligence engines, workspace store logic, reports or exports. All work stays in `src/components/matches/maps/**` plus one CSS token block.

### 1. Dark pitch theme (matches app background)
- `map-stage.tsx`: replace the green gradient + mown-grass banding with app-surface tokens — deep `background`/`card` gradient, subtle vignette, faint grid, thin inner ring. New pitch tokens (`--pitch-surface`, `--pitch-line`, `--pitch-line-soft`, `--pitch-accent`) added to `src/styles.css` for light + dark.
- `map-pitch.tsx`: redraw lines with hairline low-opacity strokes, add the missing D-arcs, corner arcs and goals, so the pitch reads like the reference screenshot (dark canvas, ghost-white lines).

### 2. Professional marker language (Pass Map / all arrow maps)
- `arrows-layer.tsx`: thinner tapered lines, rounded caps, small crisp arrowheads, opacity ramp, dashed for long balls; hovered/selected action lifts with a glow instead of a colour swap.
- `points-layer.tsx`: two marker styles — filled origin dot and hollow ring destination — exactly the origin-dot/ring pairing in the reference. Sizes scale with zoom so they stay legible.
- Shots get distinct glyphs: goal = filled ring + halo, on target = solid dot, off target = hollow, blocked = cross.

### 3. Half-pitch and box views
- New `MapPitch` variants: `full`, `attacking-half`, `penalty-box` (side-aware, reusing existing `pitch-geometry` constants — no geometry math changes).
- `MapDefinition` gains an optional presentation-only `frame` field (`"full" | "half" | "box"`, default `full`). Shot Map, Touches in Box, Saves and Set-piece box maps declare `half`/`box`; container aspect switches accordingly. Pass Map stays full pitch, as requested.
- A small view-mode switch on the stage card lets staff flip Full ↔ Half ↔ Box on any map.

### 4. Heatmap suite (the missing piece)
Existing `HeatmapLayer` becomes a real analysis surface via a new `HeatmapBoard` shown when a heat map is active:
- Large **Team Heatmap** with a vertical More/Less colour scale legend.
- Side-by-side **1st Half / 2nd Half** mini heatmaps (period-scoped, independent of the global time filter so they're always comparable).
- **Individual Player Heatmaps** — responsive card grid of per-player mini pitches (shirt number, name, event count), grid/list toggle, player search, and click-to-expand fullscreen.
- Heatmap rendering improvements: gaussian splat kernel instead of a 3×3 box, higher resolution grid, smoothed cool→warm ramp on the dark pitch.
- Extra heat variants registered from existing events only: Touch Heatmap, Pass-origin Heatmap, Defensive-actions Heatmap, Attacking-third Heatmap.

### 5. Stronger toolbar / filter UX
- Toolbar: two-tier — category tabs (Passing · Attacking · Defending · Goalkeeper · Set Pieces · Overview) on row one, the maps of the active category as pills on row two. Matches the reference and removes today's crowded single wall of buttons.
- Filter bar: right-aligned time segment control (Full Match · 1st · 2nd · Custom) with the 15-minute presets tucked into the Custom popover; left side keeps Team / Players / Zone as compact selects.
- Player filter upgraded to a searchable multi-select with shirt-number avatars, position-group quick picks, and removable chips for the current selection.
- Legend moves to a left rail inside the stage card (radio-style chips with counts) as in the reference, collapsing under the pitch on narrow screens.
- Stage controls consolidated: zoom in/out, reset, fullscreen, PNG download in one icon cluster.

### 6. Analysis panel polish
Same numbers from `viz-stats.ts`; new presentation only — a summary strip of KPI tiles under the stage plus tightened top-contributor rows with inline bars.

### Technical notes
- `MapDefinition` only gains the optional `frame` field; every existing plugin keeps working untouched (registry, filters and `useFilteredEvents` unchanged).
- Heatmap board reads the same `useFilteredEvents` output; per-player and per-half slices are derived in the component, no new queries.
- All colours via semantic tokens; verified in light and dark mode, at tablet landscape and desktop widths.
