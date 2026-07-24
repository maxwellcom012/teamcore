// Small inline SVG paths used by the visualization overlay. All paths are
// authored inside a 24x24 viewBox and are scaled/translated to pitch
// coordinates by the glyph component. Keeping the geometry declarative
// (path `d` strings) keeps the renderer memo-friendly and cheap for 1000+
// events.

export interface IconDef {
  /** Path `d` in a 24x24 viewBox, centered on (12,12). */
  d: string;
  /** Stroke instead of fill (icons like shield outline). */
  stroke?: boolean;
}

export const EVENT_ICONS: Record<string, IconDef> = {
  // Defensive
  tackle: {
    // Shield outline
    d: "M12 3 L20 6 V12 C20 17 16 20 12 21 C8 20 4 17 4 12 V6 Z",
    stroke: true,
  },
  interception: {
    // Lightning bolt
    d: "M13 2 L4 14 H11 L10 22 L20 10 H13 Z",
  },
  block: {
    // Octagon
    d: "M8 3 H16 L21 8 V16 L16 21 H8 L3 16 V8 Z",
    stroke: true,
  },
  save: {
    // Goalkeeper glove (rounded 4-finger silhouette)
    d: "M6 21 V11 C6 9 8 8 9 9 L9 5 C9 3.5 11 3.5 11 5 L11 9 L13 9 L13 4 C13 2.5 15 2.5 15 4 L15 9 L17 9 L17 6 C17 4.5 19 4.5 19 6 L19 12 C19 17 16 21 12 21 Z",
    stroke: true,
  },
  clearance: {
    // Simple diagonal chevron
    d: "M4 20 L14 10 L11 10 L20 4 L18 13 L15 10 L6 21 Z",
  },
  duel: {
    // Crossed swords (two diagonals with hilts)
    d: "M4 4 L20 20 M20 4 L4 20 M2 6 H6 M18 22 H22 M2 18 H6 M18 2 H22",
    stroke: true,
  },
  aerial_duel: {
    d: "M4 4 L20 20 M20 4 L4 20 M12 2 V6 M12 18 V22",
    stroke: true,
  },
  turnover_won: {
    // Filled circle → drawn by renderer as a plain circle, this is a fallback star
    d: "M12 5 A7 7 0 1 0 12 19 A7 7 0 1 0 12 5",
  },
  turnover_lost: {
    // X
    d: "M5 5 L19 19 M19 5 L5 19",
    stroke: true,
  },
  goal: {
    // Small football / target
    d: "M12 4 A8 8 0 1 0 12 20 A8 8 0 1 0 12 4 M12 4 V20 M4 12 H20",
    stroke: true,
  },
  own_goal: {
    d: "M5 5 L19 19 M19 5 L5 19 M12 4 A8 8 0 1 0 12 20 A8 8 0 1 0 12 4",
    stroke: true,
  },
  yellow_card: {
    d: "M8 4 H16 V20 H8 Z",
  },
  red_card: {
    d: "M8 4 H16 V20 H8 Z",
  },
  second_yellow: {
    d: "M8 4 H16 V20 H8 Z",
  },
  foul_committed: {
    // Whistle-ish (circle + rectangle)
    d: "M4 10 H14 V16 H4 Z M14 12 A3 3 0 1 0 14 14",
    stroke: true,
  },
  foul_won: {
    d: "M4 10 H14 V16 H4 Z M14 12 A3 3 0 1 0 14 14",
    stroke: true,
  },
  offside: {
    d: "M6 4 V20 M6 6 H18 L14 12 L18 18 H6",
    stroke: true,
  },
};
