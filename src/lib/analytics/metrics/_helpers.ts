// Shared helpers used by metric modules. Kept intentionally tiny — metrics
// should be single-purpose and rely on Football Context for tactical facts.

import { isPassEvent, passTotals, type RatioTotals } from "@/lib/matches/action-taxonomy";
import {
  isFailureOutcome,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import type { AnalyticsContext, EventPair } from "../core/analytics-context";
import type { MetricBreakdown, MetricResult, MetricCategory } from "../core/metric-result";

// The pass family is defined once, in the shared action taxonomy. Analytics
// never keeps its own list, so Match, Player, Team and Visualization always
// agree on what counts as a pass.
export function isPassType(type?: string): boolean {
  return isPassEvent({ event_type: type });
}

/**
 * Pass volume/accuracy for the whole context, counted by the shared taxonomy:
 * accuracy is successful / decided (untagged results stay out of the
 * denominator). Every passing metric reads its numbers from here.
 */
export function passRatioTotals(ctx: AnalyticsContext): RatioTotals {
  return passTotals(ctx.pairs.map((p) => p.event));
}


// Success/failure always come from the shared classification layer, so the
// meaning of a result never differs between modules. Callers that only have
// the result value get the generic (non shot-specific) reading.
export function isSuccess(outcome?: string | null, eventType = "pass"): boolean {
  return isSuccessOutcome({ event_type: eventType, outcome });
}

export function isFailure(outcome?: string | null, eventType = "pass"): boolean {
  return isFailureOutcome({ event_type: eventType, outcome });
}

// Preferred form: the event's OWN type decides what its result means (a duel
// "won" and a pass "complete" are both successes, a shot "goal" is a success,
// and none of them may be read with another family's rules).
export function isSuccessPair(p: EventPair): boolean {
  return isSuccessOutcome({ event_type: p.event.event_type, outcome: p.event.outcome });
}

export function isFailurePair(p: EventPair): boolean {
  return isFailureOutcome({ event_type: p.event.event_type, outcome: p.event.outcome });
}

// Predicate reused by many metrics — a pair whose event is a pass of any kind.
export function isPassPair(p: EventPair): boolean {
  return isPassType(p.event.event_type);
}

// Successful pass predicate (used by 3+ metrics: accuracy, entries, switches…).
export function isSuccessfulPassPair(p: EventPair): boolean {
  return isPassPair(p) && isSuccessPair(p);
}

// Euclidean length of a pass in normalized pitch units (0..100 on each axis).
// Uses the orientation-normalized coordinates from FootballContext so the value
// is independent of attacking direction.
export function passLength(p: EventPair): number | null {
  const s = p.context.start,
    e = p.context.end;
  if (!s || !e) return null;
  const dx = e.x - s.x,
    dy = e.y - s.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Absolute lateral swing on normalized coords. Used for switch-of-play detection.
export function lateralSwing(p: EventPair): number | null {
  const s = p.context.start,
    e = p.context.end;
  if (!s || !e) return null;
  return Math.abs(e.x - s.x);
}

export function mean(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

export interface CountByOutcome {
  total: number;
  successful: number;
  unsuccessful: number;
}

export function countByOutcome(pairs: EventPair[]): CountByOutcome {
  let total = 0,
    successful = 0,
    unsuccessful = 0;
  for (const p of pairs) {
    total++;
    if (isSuccessPair(p)) successful++;
    else if (isFailurePair(p)) unsuccessful++;
  }
  return { total, successful, unsuccessful };
}

export function groupByPlayer(pairs: EventPair[]): MetricBreakdown[] {
  const map = new Map<string, MetricBreakdown>();
  for (const p of pairs) {
    const event = p.event;
    const key = event.player_id ?? "unknown";
    const row = map.get(key) ?? { key, total: 0, successful: 0, unsuccessful: 0 };
    row.total++;
    if (isSuccessPair(p)) row.successful = (row.successful ?? 0) + 1;
    else if (isFailurePair(p)) row.unsuccessful = (row.unsuccessful ?? 0) + 1;
    map.set(key, row);
  }
  return Array.from(map.values());
}

export function makeCountResult(
  metricId: string,
  label: string,
  category: MetricCategory,
  pairs: EventPair[],
): MetricResult {
  const { total, successful, unsuccessful } = countByOutcome(pairs);
  const successRate =
    successful + unsuccessful > 0 ? successful / (successful + unsuccessful) : undefined;
  return {
    metricId,
    label,
    category,
    total,
    successful,
    unsuccessful,
    successRate,
    breakdownByPlayer: groupByPlayer(pairs),
  };
}

export function filterPairs(
  ctx: AnalyticsContext,
  predicate: (p: EventPair) => boolean,
): EventPair[] {
  return ctx.pairs.filter(predicate);
}

// Ordered EventPair[] per possession id. Order matches ctx.pairs order, which
// is the caller-provided event order (chronological in practice). Used by
// sequence-aware metrics like assists / pre-assists.
export function pairsByPossession(ctx: AnalyticsContext): Map<string, EventPair[]> {
  const map = new Map<string, EventPair[]>();
  for (const p of ctx.pairs) {
    const pid = p.event.possession_id;
    if (!pid) continue;
    const arr = map.get(pid);
    if (arr) arr.push(p);
    else map.set(pid, [p]);
  }
  return map;
}

// Aggregate scalar (value) result — for continuous metrics like average lengths
// or total distance gain. Preserves the standard MetricResult shape.
export function makeScalarResult(
  metricId: string,
  label: string,
  category: MetricCategory,
  value: number | undefined,
  total: number,
  meta?: Record<string, unknown>,
): MetricResult {
  return { metricId, label, category, total, value, meta };
}

// Convert an event's clock position to a single seconds scalar. Returns null
// when the raw event lacks a minute. Used by any duration-sensitive metric.
export function eventTimeSeconds(e: { minute?: number; second?: number }): number | null {
  if (e.minute == null) return null;
  return e.minute * 60 + (e.second ?? 0);
}
