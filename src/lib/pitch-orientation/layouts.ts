// Pluggable pitch layout registry.
//
// A "layout" partitions the normalized pitch (our team attacks toward y=100)
// into named zones. Analytics never hard-code zone boundaries — they ask a
// layout to classify a point. Future layouts (fifths, tactical 5x4 grid,
// custom coach zones) plug in without touching existing engine code.

import type { Point } from "./geometry";

export interface PitchLayout<Zone extends string = string> {
  id: string;
  label: string;
  zones: readonly Zone[];
  classify: (p: Point) => Zone;
}

// -- Registry --------------------------------------------------------------

const registry = new Map<string, PitchLayout<string>>();

export function registerPitchLayout<Z extends string>(layout: PitchLayout<Z>): void {
  registry.set(layout.id, layout as PitchLayout<string>);
}

export function getPitchLayout(id: string): PitchLayout<string> {
  const layout = registry.get(id);
  if (!layout) throw new Error(`Unknown pitch layout: ${id}`);
  return layout;
}

export function listPitchLayouts(): PitchLayout<string>[] {
  return Array.from(registry.values());
}

// -- Default layout: thirds ------------------------------------------------

export type PitchThird = "defensive" | "middle" | "attacking";

const DEF_MAX = 100 / 3;
const MID_MAX = (2 * 100) / 3;

export const THIRDS_LAYOUT: PitchLayout<PitchThird> = {
  id: "thirds",
  label: "Pitch Thirds",
  zones: ["defensive", "middle", "attacking"] as const,
  classify: (p) => {
    if (p.y < DEF_MAX) return "defensive";
    if (p.y < MID_MAX) return "middle";
    return "attacking";
  },
};

registerPitchLayout(THIRDS_LAYOUT);

// -- Convenience helpers on the default (thirds) layout --------------------

export function getPitchThird(p: Point): PitchThird {
  return THIRDS_LAYOUT.classify(p);
}

export type FieldHalf = "own" | "opponent";

export function getFieldHalf(p: Point): FieldHalf {
  return p.y < 50 ? "own" : "opponent";
}

function thirdIndex(t: PitchThird): number {
  return t === "defensive" ? 0 : t === "middle" ? 1 : 2;
}

export function crossedThird(from: Point, to: Point): boolean {
  return thirdIndex(getPitchThird(to)) > thirdIndex(getPitchThird(from));
}

export function crossedMiddleThird(from: Point, to: Point): boolean {
  return (
    (getPitchThird(from) !== "middle" && getPitchThird(to) === "middle") ||
    (getPitchThird(from) === "defensive" && thirdIndex(getPitchThird(to)) >= 1)
  );
}

export function enteredFinalThird(from: Point, to: Point): boolean {
  return getPitchThird(from) !== "attacking" && getPitchThird(to) === "attacking";
}

export function leftDefensiveThird(from: Point, to: Point): boolean {
  return getPitchThird(from) === "defensive" && getPitchThird(to) !== "defensive";
}

// -- Generic zone-transition helpers (layout-agnostic) --------------------

export function classifyIn<Z extends string>(layout: PitchLayout<Z>, p: Point): Z {
  return layout.classify(p);
}

export function enteredZone<Z extends string>(
  layout: PitchLayout<Z>,
  from: Point,
  to: Point,
  zone: Z,
): boolean {
  return layout.classify(from) !== zone && layout.classify(to) === zone;
}
