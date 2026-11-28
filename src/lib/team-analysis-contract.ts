import { z } from "zod";

const strings = z.union([z.string(), z.array(z.string()).max(1000)]).optional();
export const teamAnalysisFilters = z.object({
  season_id: strings, competition_type: strings,
  venue_type: z.union([z.enum(["home", "away", "neutral"]), z.array(z.enum(["home", "away", "neutral"]))]).optional(),
  league_only: z.boolean().optional(), cup_only: z.boolean().optional(),
  friendly_only: z.boolean().optional(), official_only: z.boolean().optional(),
  home_only: z.boolean().optional(), away_only: z.boolean().optional(),
  date_from: z.string().max(40).optional(), date_to: z.string().max(40).optional(),
  include_in_progress: z.boolean().optional(), include_unplayed: z.boolean().optional(),
  match_ids: z.array(z.string().uuid()).max(1000).optional(),
});
export const teamAnalysisRequest = z.object({
  section: z.enum(["statistics", "passing", "attacking", "defending", "setPieces", "transitions", "intelligence", "sequences"]),
  filters: teamAnalysisFilters.default({}),
  sequenceFilter: z.object({
    types: z.array(z.string()).max(20).optional(),
    startThirds: z.array(z.enum(["defensive", "middle", "attacking"])).optional(),
    outcomes: z.array(z.string()).max(20).optional(),
    playerIds: z.array(z.string().uuid()).max(200).optional(),
  }).optional(),
});
export type TeamAnalysisSection = z.infer<typeof teamAnalysisRequest>["section"];

// Deterministic, versioned key. Rates are never averaged across matches.
export function analysisCacheKey(section: string, ids: string[], filters: unknown) {
  const stable = (v: unknown): unknown => {
    if (Array.isArray(v)) return [...v].sort().map(stable);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, value]) => [k, stable(value)]));
    return v;
  };
  return JSON.stringify(["canonical-team-v15", section, [...new Set(ids)].sort(), stable(filters)]);
}