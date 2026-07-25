// Pure helpers to group player positions and detect meaningful mismatches.
// No React, no I/O. Consumed by the comparison UI.

export type PositionGroup =
  | "goalkeepers"
  | "defenders"
  | "midfielders"
  | "attackers"
  | "other";

export const POSITION_GROUP_LABEL: Record<PositionGroup, string> = {
  goalkeepers: "Goalkeepers",
  defenders: "Defenders",
  midfielders: "Midfielders",
  attackers: "Attackers",
  other: "Other",
};

const GK = new Set(["GK"]);
const DEF = new Set(["CB", "RB", "LB", "RWB", "LWB", "DF", "SW"]);
const MID = new Set(["DM", "CDM", "CM", "AM", "CAM", "LM", "RM", "MF"]);
const ATT = new Set(["RW", "LW", "ST", "CF", "SS", "FW"]);

export function positionGroup(pos: string | null | undefined): PositionGroup {
  if (!pos) return "other";
  const p = pos.trim().toUpperCase();
  if (GK.has(p)) return "goalkeepers";
  if (DEF.has(p)) return "defenders";
  if (MID.has(p)) return "midfielders";
  if (ATT.has(p)) return "attackers";
  return "other";
}

export const POSITION_GROUP_ORDER: PositionGroup[] = [
  "goalkeepers",
  "defenders",
  "midfielders",
  "attackers",
  "other",
];

/**
 * True when the selected set spans positional roles that make direct
 * numerical comparison misleading (e.g. GK vs ST). "Other" is ignored.
 */
export function hasPositionMismatch(
  positions: (string | null | undefined)[],
): boolean {
  const groups = new Set<PositionGroup>();
  for (const p of positions) {
    const g = positionGroup(p);
    if (g !== "other") groups.add(g);
  }
  if (groups.size <= 1) return false;
  // GK alongside anything is always a mismatch.
  if (groups.has("goalkeepers")) return true;
  // Attackers vs defenders is a mismatch; midfielders bridge either.
  if (groups.has("attackers") && groups.has("defenders")) return true;
  return false;
}
