// Pitch Orientation Engine — Phase 6C.4 (v2)
//
// Pure, UI-independent, DB-independent. Single source of truth for football
// geometry. Analytics, maps, heatmaps, pass networks, field tilt, xT, and
// every future football calculation must consume this module rather than
// re-deriving orientation logic.
//
// Design pillars:
//   1. Segment-based orientation — works for halves, extra time, penalties,
//      training matches, and partial video clips through the same API.
//   2. Pluggable pitch layouts — the default is thirds; future layouts
//      (fifths, tactical grids, custom coach zones) register into the same
//      layout registry without touching existing analytics.
//   3. Geometry namespace — goals, boxes, corridors, half-spaces, arcs,
//      angles, and distances all live here.

export * from "./geometry";
export * from "./direction";
export * from "./segments";
export * from "./layouts";
export * from "./zones";
export * from "./orientation";
