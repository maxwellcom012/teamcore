// Pitch Orientation Engine — Phase 6C.4
// Pure, UI-independent helpers. No side effects, no DB writes, no event mutation.
//
// Convention: all functions operate in the NORMALIZED frame where our team
// attacks toward y = 100 (own goal at y = 0). Use `normalizeCoordinates` to
// convert raw tagged coordinates into this frame before calling the rest of
// the engine.

export * from "./geometry";
export * from "./direction";
export * from "./thirds";
export * from "./zones";
export * from "./orientation";
