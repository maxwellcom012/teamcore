// Chance-creation helpers. Uses the shot core event and possession chains
// from Football Context; the SCA/GCA "actions before shot" definition is a
// heuristic and every metric that consumes it must set meta.heuristic = true.
//
// Shots come through the canonical shot resolver, so an attempt tagged as a
// `shot` plus a separate `goal` row is one attempt — never two shot-ending
// possessions, and never a duplicate row occupying a slot in the SCA window.

import type { AnalyticsContext, EventPair } from "../core/analytics-context";
import { buildPossessionAggregates, type PossessionAggregate } from "./_possession-helpers";
import { isGoalEvent, isShotAttempt } from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";

/** Ids of the rows the shared resolver keeps as real attempts. */
function resolvedShotIds(ctx: AnalyticsContext): Set<string> {
  const cache = ctx as AnalyticsContext & { __resolvedShotIds?: Set<string> };
  if (cache.__resolvedShotIds) return cache.__resolvedShotIds;
  const kept = resolveShotAttempts(
    ctx.pairs.map((p) => ({
      id: p.event.id,
      event_type: p.event.event_type,
      outcome: p.event.outcome,
      match_id: p.event.match_id ?? null,
      player_id: p.event.player_id ?? null,
      side: p.event.side ?? null,
      minute: p.event.minute ?? null,
      second: p.event.second ?? null,
      parent_event_id: p.event.parent_event_id ?? null,
    })),
  );
  const ids = new Set(kept.map((e) => e.id));
  cache.__resolvedShotIds = ids;
  return ids;
}

/** Per-event shot family test (no de-duplication). */
export function isShotFamilyPair(p: EventPair): boolean {
  return isShotAttempt(p.event);
}

export function isShotPair(p: EventPair, ctx?: AnalyticsContext): boolean {
  if (!isShotAttempt(p.event)) return false;
  return ctx ? resolvedShotIds(ctx).has(p.event.id) : true;
}

export function isGoalPair(p: EventPair, ctx?: AnalyticsContext): boolean {
  return isShotPair(p, ctx) && isGoalEvent(p.event);
}

export function endsWithShot(agg: PossessionAggregate, ctx?: AnalyticsContext): boolean {
  const last = lastAttempt(agg, ctx);
  return !!last && isShotPair(last, ctx);
}

export function endsWithGoal(agg: PossessionAggregate, ctx?: AnalyticsContext): boolean {
  const last = lastAttempt(agg, ctx);
  return !!last && isGoalPair(last, ctx);
}

/**
 * The final action of the possession, ignoring shot-family rows the resolver
 * dropped as duplicates of the attempt already counted.
 */
function lastAttempt(agg: PossessionAggregate, ctx?: AnalyticsContext): EventPair | undefined {
  for (let i = agg.pairs.length - 1; i >= 0; i--) {
    const p = agg.pairs[i];
    if (ctx && isShotFamilyPair(p) && !isShotPair(p, ctx)) continue;
    return p;
  }
  return undefined;
}

export function possessionsEndingWithShot(ctx: AnalyticsContext): PossessionAggregate[] {
  return buildPossessionAggregates(ctx).filter((agg) => endsWithShot(agg, ctx));
}

// Reference window used by both SCA and GCA. Two actions before the shot,
// per StatsBomb's chance-creating action convention.
export const SCA_WINDOW = 2;

function actionsBeforeShot(
  agg: PossessionAggregate,
  window: number,
  ctx: AnalyticsContext,
): EventPair[] {
  // Build the chain without duplicate shot rows, so the two credited actions
  // are real build-up actions rather than another row for the same attempt.
  const chain = agg.pairs.filter((p) => !isShotFamilyPair(p) || isShotPair(p, ctx));
  const n = chain.length;
  const out: EventPair[] = [];
  const start = Math.max(0, n - 1 - window);
  for (let i = start; i < n - 1; i++) out.push(chain[i]);
  return out;
}

export function shotCreatingActions(ctx: AnalyticsContext): EventPair[] {
  const out: EventPair[] = [];
  for (const agg of buildPossessionAggregates(ctx)) {
    if (!endsWithShot(agg, ctx)) continue;
    out.push(...actionsBeforeShot(agg, SCA_WINDOW, ctx));
  }
  return out;
}

export function goalCreatingActions(ctx: AnalyticsContext): EventPair[] {
  const out: EventPair[] = [];
  for (const agg of buildPossessionAggregates(ctx)) {
    if (!endsWithGoal(agg, ctx)) continue;
    out.push(...actionsBeforeShot(agg, SCA_WINDOW, ctx));
  }
  return out;
}
