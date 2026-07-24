// Heuristic team-shape helpers. Uses event start positions only — no player
// tracking data — so every consumer must flag meta.heuristic = true.

import type { AnalyticsContext, EventPair } from "../core/analytics-context";
import { meanBy, stddev } from "./_stats-helpers";
import { startX, startY } from "./_territory-helpers";

const DEFENSIVE_ACTION_TYPES = new Set([
  "tackle",
  "interception",
  "clearance",
  "recovery",
  "block",
  "turnover_won",
  "defensive_duel",
]);

const ATTACKING_ACTION_TYPES = new Set([
  "shot",
  "pass_key",
  "cross",
  "through_ball",
  "dribble",
]);

export function isDefensiveActionPair(p: EventPair): boolean {
  return !!p.event.event_type && DEFENSIVE_ACTION_TYPES.has(p.event.event_type);
}

export function isAttackingActionPair(p: EventPair): boolean {
  return !!p.event.event_type && ATTACKING_ACTION_TYPES.has(p.event.event_type);
}

export function averageDefensiveLineHeight(ctx: AnalyticsContext): number | undefined {
  return meanBy(ctx.pairs.filter(isDefensiveActionPair), startY);
}

export function averageAttackingLineHeight(ctx: AnalyticsContext): number | undefined {
  return meanBy(ctx.pairs.filter(isAttackingActionPair), startY);
}

export function averageTeamHeight(ctx: AnalyticsContext): number | undefined {
  return meanBy(ctx.pairs, startY);
}

export function teamWidthEstimate(ctx: AnalyticsContext): number | undefined {
  const xs: number[] = [];
  for (const p of ctx.pairs) { const x = startX(p); if (x != null) xs.push(x); }
  return xs.length >= 2 ? stddev(xs) : undefined;
}

export function compactnessEstimate(ctx: AnalyticsContext): number | undefined {
  const att = averageAttackingLineHeight(ctx);
  const def = averageDefensiveLineHeight(ctx);
  if (att == null || def == null) return undefined;
  return Math.abs(att - def);
}
