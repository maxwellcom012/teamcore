// Attacking corner tactics — pure, derived from tagged corner deliveries only.
// Coordinates are oriented (our attack runs to x = 100). Zones reuse the
// canonical cornerZoneOf classifier and are only grouped into the analyst's
// Front / Centre / Back language; nothing is estimated for untagged targets.

import type { DeliveryPoint } from "./analysis";
import { cornerZoneOf, type CornerZoneKey } from "./corner-zones";

export type CornerSide = "left" | "right";
export type TacticalZone = "front" | "centre" | "back" | "edge" | "short" | "other";

export const TACTICAL_ZONES: readonly { key: TacticalZone; label: string }[] = [
  { key: "front", label: "Front zone (near post)" },
  { key: "centre", label: "Centre (six-yard & spot)" },
  { key: "back", label: "Back zone (far post)" },
  { key: "edge", label: "Edge of box" },
  { key: "short", label: "Short corner" },
  { key: "other", label: "Elsewhere" },
];

const GROUP: Record<CornerZoneKey, TacticalZone> = {
  near_post: "front",
  six_yard: "centre",
  penalty_spot: "centre",
  far_post: "back",
  edge_of_box: "edge",
  short: "short",
  other: "other",
};

/** Facing the opponent goal (x = 100), low y is our left. */
export const cornerSideOf = (y: number): CornerSide => (y < 50 ? "left" : "right");

export interface TacticalCorner {
  id: string;
  matchId: string;
  playerId: string | null;
  minute: number | null;
  side: CornerSide;
  zone: TacticalZone;
  x: number;
  y: number;
  endX: number;
  endY: number;
  won: boolean | null;
}

export interface ZoneSummary {
  key: TacticalZone;
  label: string;
  count: number;
  won: number;
  lost: number;
  /** won / decided, null with nothing decided. */
  winRate: number | null;
}

export interface CornerTactics {
  corners: TacticalCorner[];
  zones: ZoneSummary[];
  noTarget: number;
  bySide: Record<CornerSide, number>;
}

export function analyseCornerTactics(
  points: readonly DeliveryPoint[],
  side: CornerSide | "all" = "all",
): CornerTactics {
  const all: TacticalCorner[] = [];
  let noTarget = 0;
  for (const p of points) {
    if (p.endX == null || p.endY == null) {
      if (side === "all" || cornerSideOf(p.y) === side) noTarget++;
      continue;
    }
    all.push({
      id: p.id,
      matchId: p.matchId,
      playerId: p.playerId,
      minute: p.minute,
      side: cornerSideOf(p.y),
      zone: GROUP[cornerZoneOf({ x: p.x, y: p.y }, { x: p.endX, y: p.endY })],
      x: p.x,
      y: p.y,
      endX: p.endX,
      endY: p.endY,
      won: p.won,
    });
  }
  const bySide = {
    left: all.filter((c) => c.side === "left").length,
    right: all.filter((c) => c.side === "right").length,
  };
  const corners = side === "all" ? all : all.filter((c) => c.side === side);
  const zones = TACTICAL_ZONES.map(({ key, label }) => {
    const z = corners.filter((c) => c.zone === key);
    const won = z.filter((c) => c.won === true).length;
    const lost = z.filter((c) => c.won === false).length;
    return { key, label, count: z.length, won, lost, winRate: won + lost > 0 ? (won / (won + lost)) * 100 : null };
  });
  return { corners, zones, noTarget, bySide };
}

export interface TakerRow {
  playerId: string;
  corners: number;
  cornersWon: number;
  cornersDecided: number;
  freeKicks: number;
  freeKicksWon: number;
  freeKicksDecided: number;
  total: number;
  successful: number;
  /** successful / decided across both, null with nothing decided. */
  successRate: number | null;
}

/** Set-piece takers ranked by successful deliveries, then volume. */
export function setPieceTakers(
  corners: readonly DeliveryPoint[],
  freeKicks: readonly DeliveryPoint[],
): TakerRow[] {
  const rows = new Map<string, TakerRow>();
  const get = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { playerId: id, corners: 0, cornersWon: 0, cornersDecided: 0, freeKicks: 0, freeKicksWon: 0, freeKicksDecided: 0, total: 0, successful: 0, successRate: null };
      rows.set(id, r);
    }
    return r;
  };
  for (const p of corners) {
    if (!p.playerId) continue;
    const r = get(p.playerId);
    r.corners++;
    if (p.won !== null) r.cornersDecided++;
    if (p.won === true) r.cornersWon++;
  }
  for (const p of freeKicks) {
    if (!p.playerId) continue;
    const r = get(p.playerId);
    r.freeKicks++;
    if (p.won !== null) r.freeKicksDecided++;
    if (p.won === true) r.freeKicksWon++;
  }
  for (const r of rows.values()) {
    r.total = r.corners + r.freeKicks;
    r.successful = r.cornersWon + r.freeKicksWon;
    const decided = r.cornersDecided + r.freeKicksDecided;
    r.successRate = decided > 0 ? (r.successful / decided) * 100 : null;
  }
  return [...rows.values()].sort((a, b) => b.successful - a.successful || b.total - a.total);
}
