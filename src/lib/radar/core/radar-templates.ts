// Position-aware radar templates.
//
// A template is a pure descriptor: it lists which statistic categories to
// emphasize (in order) plus optional stat-ID include / exclude lists. It
// performs NO calculations. The radar UI uses a template to pre-select
// which axes to render so a comparison of two attackers highlights
// attacking / creation axes while a comparison of two defenders highlights
// defensive / discipline / participation axes — inspired by the
// StatsBomb / Wyscout / datamb.football position radars.

import type { RadarInput, RadarStat } from "./radar-types";

export type RadarTemplateId =
  | "auto"
  | "attacker"
  | "midfielder"
  | "defender"
  | "goalkeeper"
  | "balanced";

export interface RadarTemplate {
  id: RadarTemplateId;
  label: string;
  /** Ordered list of engine category ids to keep. Others are dropped. */
  categories: string[];
  /** Explicit stat-ids to always include (even if their category was cut). */
  includeIds?: string[];
  /** Stat-ids to always exclude regardless of category. */
  excludeIds?: string[];
  /**
   * Stat-ids that remain **available** in the template but start hidden
   * (rendered as clickable toggles). Used for participation counters
   * (matches played / starts / minutes per match) that clutter the radar
   * unless the coach explicitly wants them.
   */
  defaultHiddenIds?: string[];
  /** Positional group ids this template auto-matches. */
  matches: readonly PositionGroupId[];
}

export type PositionGroupId =
  | "goalkeepers"
  | "defenders"
  | "midfielders"
  | "attackers"
  | "other";

// ---- Concrete templates ----------------------------------------------------
// Ordering of the `categories` array drives the axis order on the radar.

// Participation counters that are visually noisy on a radar (they scale
// with match count, not performance). Kept as opt-in chips.
const PARTICIPATION_HIDDEN = ["matches_played", "starts", "minutes_per_match"];

const ATTACKER: RadarTemplate = {
  id: "attacker",
  label: "Attacker",
  categories: ["attacking", "creation", "participation"],
  excludeIds: ["own_goals"],
  defaultHiddenIds: PARTICIPATION_HIDDEN,
  matches: ["attackers"],
};

const MIDFIELDER: RadarTemplate = {
  id: "midfielder",
  label: "Midfielder",
  categories: ["creation", "attacking", "defensive", "participation"],
  excludeIds: ["own_goals"],
  defaultHiddenIds: PARTICIPATION_HIDDEN,
  matches: ["midfielders"],
};

const DEFENDER: RadarTemplate = {
  id: "defender",
  label: "Defender",
  categories: ["defensive", "participation", "creation"],
  excludeIds: [],
  defaultHiddenIds: PARTICIPATION_HIDDEN,
  matches: ["defenders"],
};

const GOALKEEPER: RadarTemplate = {
  id: "goalkeeper",
  label: "Goalkeeper",
  categories: ["goalkeeping", "participation"],
  excludeIds: ["goals", "assists", "own_goals"],
  defaultHiddenIds: PARTICIPATION_HIDDEN,
  matches: ["goalkeepers"],
};

const BALANCED: RadarTemplate = {
  id: "balanced",
  label: "All",
  categories: [
    "participation",
    "attacking",
    "creation",
    "defensive",
    "goalkeeping",
    "other",
  ],
  defaultHiddenIds: PARTICIPATION_HIDDEN,
  matches: ["other"],
};

export const RADAR_TEMPLATES: RadarTemplate[] = [
  ATTACKER,
  MIDFIELDER,
  DEFENDER,
  GOALKEEPER,
  BALANCED,
];

export const RADAR_TEMPLATE_BY_ID: Record<
  Exclude<RadarTemplateId, "auto">,
  RadarTemplate
> = {
  attacker: ATTACKER,
  midfielder: MIDFIELDER,
  defender: DEFENDER,
  goalkeeper: GOALKEEPER,
  balanced: BALANCED,
};

// ---- Auto-detection --------------------------------------------------------

/**
 * Pick the template whose position group is dominant in the selection.
 * If groups tie or diverge (e.g. GK vs ST), fall back to `balanced`.
 */
export function pickTemplateForPositions(
  groups: (PositionGroupId | null | undefined)[],
): RadarTemplate {
  const counts = new Map<PositionGroupId, number>();
  for (const g of groups) {
    if (!g || g === "other") continue;
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  if (counts.size === 0) return BALANCED;
  if (counts.size > 1) return BALANCED; // mixed roles → keep everything visible
  const [only] = [...counts.keys()];
  const t = RADAR_TEMPLATES.find((tpl) => tpl.matches.includes(only));
  return t ?? BALANCED;
}

// ---- Application to a RadarInput ------------------------------------------

/**
 * Filter + reorder a RadarInput according to a template. The series (i.e.
 * per-player values) are left untouched — only the visible axes and their
 * order change. Missing stat-ids are silently ignored.
 */
export function applyRadarTemplate(
  input: RadarInput,
  template: RadarTemplate,
): RadarInput {
  const catOrder = new Map<string, number>();
  template.categories.forEach((c, i) => catOrder.set(c, i));
  const include = new Set(template.includeIds ?? []);
  const exclude = new Set(template.excludeIds ?? []);

  const kept: RadarStat[] = [];
  for (const stat of input.stats) {
    if (exclude.has(stat.id)) continue;
    const inCategory = catOrder.has(stat.category);
    const forcedIn = include.has(stat.id);
    if (!inCategory && !forcedIn) continue;
    kept.push(stat);
  }

  kept.sort((a, b) => {
    const ai = catOrder.get(a.category) ?? Number.POSITIVE_INFINITY;
    const bi = catOrder.get(b.category) ?? Number.POSITIVE_INFINITY;
    if (ai !== bi) return ai - bi;
    return a.label.localeCompare(b.label);
  });

  return { ...input, stats: kept };
}

/** Default axis ids visible when a template first mounts. */
export function templateDefaultCategories(template: RadarTemplate): string[] {
  return [...template.categories];
}
