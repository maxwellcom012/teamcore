// The Analytics Engine assembles an AnalyticsContext from the Football
// Context layer, then executes registered metrics against it. It never
// knows what metrics exist — it only iterates the registry.

import {
  buildEventContextsFromPeriods,
  buildPossessionContexts,
  indexContexts,
  toContextEvent,
  type ContextEvent,
  type EventContext,
  type PossessionContext,
  type RawMatchEventRow,
} from "@/lib/football-context";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";
import type {
  AnalyticsCompetitionInfo,
  AnalyticsContext,
  AnalyticsFilters,
  AnalyticsFormationInfo,
  AnalyticsMatchInfo,
  AnalyticsTeamInfo,
  EventPair,
} from "./analytics-context";
import { matchesFilters } from "./analytics-context";
import { getMetric, listMetrics } from "./metric-registry";
import type { MetricDefinition } from "./metric-types";
import type { MetricResult } from "./metric-result";

export interface EngineInput {
  events: RawMatchEventRow[];
  orientation: PeriodOrientationConfig;
  filters?: AnalyticsFilters;
  // Optional pass-through metadata — attached to AnalyticsContext unchanged.
  match?: AnalyticsMatchInfo;
  team?: AnalyticsTeamInfo;
  opponent?: AnalyticsTeamInfo;
  competition?: AnalyticsCompetitionInfo;
  formation?: AnalyticsFormationInfo;
  metadata?: Record<string, unknown>;
}

// Build a fully-populated AnalyticsContext once — reused across every metric.
export function buildAnalyticsContext(input: EngineInput): AnalyticsContext {
  const filters = input.filters ?? {};
  const contextEvents: ContextEvent[] = input.events.map(toContextEvent);
  const contexts: EventContext[] = buildEventContextsFromPeriods(input.events, input.orientation);

  const rawPairs: EventPair[] = contextEvents.map((event, i) => ({ event, context: contexts[i] }));
  const pairs = rawPairs.filter((p) => matchesFilters(p, filters));

  const events = pairs.map((p) => p.event);
  const ctxs = pairs.map((p) => p.context);
  const index = indexContexts(ctxs, events);
  const possessions: PossessionContext[] = buildPossessionContexts(
    index.byPossession,
    new Map(
      Array.from(index.byPossession.keys()).map((pid) => [
        pid,
        events.filter((e) => e.possession_id === pid),
      ]),
    ),
  );

  return {
    pairs,
    events,
    contexts: ctxs,
    index,
    possessions,
    filters,
    match: input.match,
    team: input.team,
    opponent: input.opponent,
    competition: input.competition,
    formation: input.formation,
    metadata: input.metadata,
  };
}

// Run a single metric.
export function runMetric(metricId: string, ctx: AnalyticsContext): MetricResult {
  return getMetric(metricId).compute(ctx);
}

// Run a chosen subset (or all registered metrics if omitted).
export function runMetrics(ctx: AnalyticsContext, ids?: string[]): MetricResult[] {
  const defs: MetricDefinition[] = ids ? ids.map(getMetric) : listMetrics();
  return defs.map((d) => d.compute(ctx));
}

// One-shot: build context + run every registered metric.
export function runEngine(input: EngineInput, ids?: string[]): MetricResult[] {
  return runMetrics(buildAnalyticsContext(input), ids);
}

// Ensure built-in metrics self-register whenever this engine module is
// loaded — including deep imports that bypass the package barrel.
import "../metrics";
