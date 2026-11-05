// Corner delivery landing zones. Pure classification of the TAGGED delivery
// end point only — a corner without a tagged end point is counted as
// "no target tagged" and never placed. Coordinates are oriented (our attack
// runs to x = 100). For corners against us the box we defend is at x = 0, so
// the point is mirrored onto the attacking box before classification.

import type { DeliveryPoint } from "./analysis";

export type CornerZoneKey =
  | "near_post"
  | "six_yard"
  | "far_post"
  | "penalty_spot"
  | "edge_of_box"
  | "short"
  | "other";

export const CORNER_ZONES: readonly { key: CornerZoneKey; label: string }[] = [
  { key: "near_post", label: "Near post" },
  { key: "six_yard", label: "Six-yard box" },
  { key: "far_post", label: "Far post" },
  { key: "penalty_spot", label: "Penalty spot area" },
  { key: "edge_of_box", label: "Edge of box" },
  { key: "short", label: "Short corner" },
  { key: "other", label: "Elsewhere" },
];

// Standard pitch proportions in 0–100 units.
const BOX_X = 83; // 18-yard line
const SIX_X = 94.5;
const BOX_Y0 = 21.1;
const BOX_Y1 = 78.9;
const SIX_Y0 = 36.8;
const SIX_Y1 = 63.2;
const EDGE_X = 75;

export interface CornerZoneRow {
  key: CornerZoneKey;
  label: string;
  count: number;
  won: number;
  lost: number;
  share: number | null;
}

export interface CornerZoneResult {
  rows: CornerZoneRow[];
  /** Points that could be classified (carry a tagged end point). */
  classified: { x: number; y: number; zone: CornerZoneKey; won: boolean | null; id: string }[];
  noTarget: number;
}

export function cornerZoneOf(
  start: { x: number; y: number },
  end: { x: number; y: number },
): CornerZoneKey {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const inBox = end.x >= BOX_X && end.y >= BOX_Y0 && end.y <= BOX_Y1;
  if (!inBox && Math.hypot(dx, dy) < 20) return "short";
  if (inBox) {
    const nearIsLowY = start.y < 50;
    const inSixWidth = end.y >= SIX_Y0 && end.y <= SIX_Y1;
    if (end.x >= SIX_X && inSixWidth) return "six_yard";
    if (end.x >= SIX_X - 6) {
      if (nearIsLowY ? end.y < SIX_Y0 + 4 : end.y > SIX_Y1 - 4) return "near_post";
      if (nearIsLowY ? end.y > SIX_Y1 - 4 : end.y < SIX_Y0 + 4) return "far_post";
      return "six_yard";
    }
    if (nearIsLowY ? end.y < SIX_Y0 : end.y > SIX_Y1) return "near_post";
    if (nearIsLowY ? end.y > SIX_Y1 : end.y < SIX_Y0) return "far_post";
    return "penalty_spot";
  }
  if (end.x >= EDGE_X && end.x < BOX_X && end.y >= BOX_Y0 && end.y <= BOX_Y1) return "edge_of_box";
  return "other";
}

/** `defending` mirrors points from our box (x≈0) onto the attacking box. */
export function cornerDeliveryZones(
  points: readonly DeliveryPoint[],
  defending: boolean,
): CornerZoneResult {
  const m = (x: number) => (defending ? 100 - x : x);
  const mY = (y: number) => (defending ? 100 - y : y);
  const classified: CornerZoneResult["classified"] = [];
  let noTarget = 0;
  for (const p of points) {
    if (p.endX == null || p.endY == null) {
      noTarget++;
      continue;
    }
    const s = { x: m(p.x), y: mY(p.y) };
    const e = { x: m(p.endX), y: mY(p.endY) };
    classified.push({ id: p.id, x: e.x, y: e.y, zone: cornerZoneOf(s, e), won: p.won });
  }
  const total = classified.length;
  const rows = CORNER_ZONES.map(({ key, label }) => {
    const inZone = classified.filter((c) => c.zone === key);
    return {
      key,
      label,
      count: inZone.length,
      won: inZone.filter((c) => c.won === true).length,
      lost: inZone.filter((c) => c.won === false).length,
      share: total > 0 ? (inZone.length / total) * 100 : null,
    };
  });
  return { rows, classified, noTarget };
}
