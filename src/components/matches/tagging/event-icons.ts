// Minimal, Wyscout / The Analyst–style glyphs.
// Deliberately plain geometry (X, dot, small square, tick, triangle) — no
// decorative shields, gloves, lightning bolts, or whistles. All paths are
// authored inside a 24x24 viewBox centered on (12,12); the renderer scales
// them down to a small footprint on the pitch.

export interface IconDef {
  /** Path `d` in a 24x24 viewBox. */
  d: string;
  /** Stroke instead of fill. */
  stroke?: boolean;
}

// Common primitives
const CROSS_X = "M6 6 L18 18 M18 6 L6 18";                       // X
const DOT = "M12 8 A4 4 0 1 0 12 16 A4 4 0 1 0 12 8";            // filled dot
const RING = "M12 5 A7 7 0 1 0 12 19 A7 7 0 1 0 12 5";           // outlined ring
const SQUARE = "M8 5 H16 V19 H8 Z";                              // card
const TRI_DOWN = "M6 8 L18 8 L12 18 Z";                          // triangle
const TICK = "M5 13 L10 18 L19 7";                               // check
const BAR = "M4 12 H20";                                         // horizontal bar

export const EVENT_ICONS: Record<string, IconDef> = {
  // Defensive — plain markers
  tackle:        { d: CROSS_X, stroke: true },
  interception:  { d: TRI_DOWN, stroke: true },
  block:         { d: RING, stroke: true },
  clearance:     { d: BAR, stroke: true },
  save:          { d: RING, stroke: true },

  // Duels — X (Wyscout convention for contested actions)
  duel:          { d: CROSS_X, stroke: true },
  aerial_duel:   { d: CROSS_X, stroke: true },

  // Turnovers — plain dot / X
  turnover_won:  { d: DOT },
  turnover_lost: { d: CROSS_X, stroke: true },
  recovery:      { d: DOT },

  // Shots / goals
  goal:          { d: RING, stroke: true },
  own_goal:      { d: CROSS_X, stroke: true },

  // Discipline — small rectangle (card)
  yellow_card:   { d: SQUARE },
  red_card:      { d: SQUARE },
  second_yellow: { d: SQUARE },

  // Fouls / offside — plain tick / bar
  foul_committed: { d: CROSS_X, stroke: true },
  foul_won:       { d: TICK, stroke: true },
  offside:        { d: BAR, stroke: true },
};
