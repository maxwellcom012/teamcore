// Presentation catalogue for the Visualization Center: display order, icons
// and group labels. Kept out of the map plugins so future maps integrate
// automatically — an unknown map is appended to its category group with a
// sensible fallback icon and no code change here.

import {
  Activity,
  ArrowUpRight,
  CircleDot,
  Columns3,
  Crosshair,
  Flag,
  Flame,
  Footprints,
  Goal,
  Hand,
  LandPlot,
  Layers,
  LogIn,
  MoveUpRight,
  Network,
  Radar,
  Send,
  Shield,
  ShieldCheck,
  Split,
  Swords,
  Target,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { MapCategory, MapDefinition } from "../map-engine/map-types";

/** Explicit priority order requested by the analysis staff. */
export const MAP_ORDER: readonly string[] = [
  "pass-map",
  "pass-network-map",
  "heat-map",
  "key-passes-map",
  "progressive-passes-map",
  "long-passes-map",
  "crosses-map",
  "through-balls-map",
  "shot-map",
  "attacking-heat-map",
  "touches-in-box-map",
  "attacking-channels-map",
  "box-entry-channels-map",

  "final-third-entries-map",
  "dribbles-map",
  "ball-recoveries-map",
  "defensive-actions-map",
  "defensive-channels-map",
  "tackles-map",
  "interceptions-map",
  "clearances-map",
  "duels-map",
  "ball-losses-map",
  "goalkeeper-actions-map",
  "gk-distribution-map",
  "saves-map",
  "set-pieces-map",
  "corners-map",
  "free-kicks-map",
  "throw-ins-map",
  "goal-kicks-map",
];

const MAP_ICON: Record<string, LucideIcon> = {
  "pass-map": Send,
  "pass-network-map": Network,
  "heat-map": Radar,
  "key-passes-map": Crosshair,
  "progressive-passes-map": MoveUpRight,
  "long-passes-map": ArrowUpRight,
  "crosses-map": Wind,
  "through-balls-map": Split,
  "shot-map": Target,
  "attacking-heat-map": Flame,
  "touches-in-box-map": LandPlot,
  "attacking-channels-map": Columns3,
  "box-entry-channels-map": LogIn,

  "final-third-entries-map": Flag,
  "dribbles-map": Footprints,
  "ball-recoveries-map": Activity,
  "defensive-actions-map": Shield,
  "defensive-channels-map": Columns3,
  "tackles-map": ShieldCheck,
  "interceptions-map": Shield,
  "clearances-map": Wind,
  "duels-map": Swords,
  "ball-losses-map": CircleDot,
  "goalkeeper-actions-map": Hand,
  "gk-distribution-map": Send,
  "saves-map": Hand,
  "set-pieces-map": Flag,
  "corners-map": Flag,
  "free-kicks-map": Goal,
  "throw-ins-map": Send,
  "goal-kicks-map": Goal,
};

const CATEGORY_ICON: Record<MapCategory, LucideIcon> = {
  passing: Send,
  attacking: Target,
  defensive: Shield,
  goalkeeping: Hand,
  set_pieces: Flag,
  custom: Layers,
};

export function mapIcon(def: MapDefinition): LucideIcon {
  return MAP_ICON[def.id] ?? CATEGORY_ICON[def.category] ?? Layers;
}

export function CATEGORY_ICON_FOR(category: MapCategory): LucideIcon {
  return CATEGORY_ICON[category] ?? Layers;
}



export const CATEGORY_GROUPS: ReadonlyArray<{ key: MapCategory; label: string }> = [
  { key: "passing", label: "Passing" },
  { key: "attacking", label: "Attacking" },
  { key: "defensive", label: "Defending" },
  { key: "goalkeeping", label: "Goalkeeper" },
  { key: "set_pieces", label: "Set Pieces" },
  { key: "custom", label: "Overview" },
];

/** Sort by explicit priority; unknown maps keep registry order at the end. */
export function sortMaps(maps: readonly MapDefinition[]): MapDefinition[] {
  return [...maps].sort((a, b) => {
    const ia = MAP_ORDER.indexOf(a.id);
    const ib = MAP_ORDER.indexOf(b.id);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
}

export function groupMaps(
  maps: readonly MapDefinition[],
): Array<{ key: MapCategory; label: string; maps: MapDefinition[] }> {
  const sorted = sortMaps(maps);
  return CATEGORY_GROUPS.map((g) => ({
    ...g,
    maps: sorted.filter((m) => m.category === g.key),
  })).filter((g) => g.maps.length > 0);
}
