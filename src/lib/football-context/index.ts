// Football Context — Phase 6C.5
//
// The reusable contextual layer that sits between the Pitch Orientation
// Engine and every analytics module. Derives all tactical facts (thirds,
// zones, halves, direction of play, progression, entries, distance to
// goal) once, so analytics never re-implements football geometry.
//
// Pipeline:
//   Events → Pitch Orientation → Football Context → Analytics → UI / AI
//
// No DB writes. No event mutation. No UI concerns.

export * from "./event-context";
export * from "./possession-context";
