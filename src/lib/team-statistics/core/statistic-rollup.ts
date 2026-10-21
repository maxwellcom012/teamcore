// Sufficient statistics for exact multi-match aggregation. Football definitions
// stay in the canonical taxonomy/resolvers and registered calculators.
import { passTotals, recoveryTotals } from "@/lib/matches/action-taxonomy";
import { isShotAttempt, isSuccessOutcome } from "@/lib/matches/outcome-classification";
import { resolvedShotTotals } from "@/lib/matches/shot-resolution";
import { dedupeShotEvents, shotsWithXG, type XgEvent } from "@/lib/analytics/xg";
import { decidedOf, ofType, ownEvents, opponentEvents } from "../calculators/_helpers";
import { listTeamStatistics } from "../registry/statistic-registry";
import { createTeamStatisticsEngine, type TeamMatchStatistics, type TeamStatisticSet } from "./statistic-engine";
import type { TeamStatisticContext, TeamStatisticMatchRow, TeamStatisticsDataset } from "./statistic-types";

export interface StatisticAccumulator {
  numerator: number;
  denominator: number;
  measurable: number;
}
export interface TeamMatchRollup {
  match: TeamStatisticMatchRow;
  statistics: TeamMatchStatistics;
  accumulators: Record<string, StatisticAccumulator>;
}

const percentageDenominators: Record<string, (ctx: TeamStatisticContext) => number> = {
  win_percentage: ctx => ctx.matches.filter(m => !m.abandoned && m.score_own != null && m.score_opponent != null).length,
  pass_accuracy: ctx => passTotals(ownEvents(ctx.events)).decided,
  shot_accuracy: ctx => resolvedShotTotals(ownEvents(ctx.events).filter(isShotAttempt)).known,
  progressive_pass_share: ctx => ofType(ownEvents(ctx.events), "pass", "pass_key", "cross", "through_ball", "long_ball").filter(e => e.x_start != null && e.x_end != null && isSuccessOutcome(e)).length,
  cross_completion: ctx => passTotals(ofType(ownEvents(ctx.events), "cross")).decided,
  long_pass_completion: ctx => passTotals(ofType(ownEvents(ctx.events), "long_ball")).decided,
  dribble_success_rate: ctx => decidedOf(ownEvents(ctx.events), "dribble").length,
  tackle_success_rate: ctx => recoveryTotals(ownEvents(ctx.events)).tackleAttempts,
  duel_win_rate: ctx => decidedOf(ownEvents(ctx.events), "duel").length,
  aerial_duel_win_rate: ctx => decidedOf(ownEvents(ctx.events), "aerial_duel").length,
  save_rate: ctx => resolvedShotTotals(opponentEvents(ctx.events).filter(isShotAttempt)).onTarget,
};

export function buildTeamMatchRollup(dataset: TeamStatisticsDataset): TeamMatchRollup {
  const engine = createTeamStatisticsEngine(dataset);
  // The caller has already selected the match's status policy; include its
  // data even when it is a live/unplayed row explicitly requested by filters.
  const filters = { include_in_progress: true, include_unplayed: true };
  const ctx = engine.getContext(filters);
  const statistics = engine.getPerMatchStatistics(filters)[0];
  const match = ctx.matches[0];
  if (!match || !statistics || ctx.matches.length !== 1) throw new Error("A rollup requires exactly one match");
  const accumulators: Record<string, StatisticAccumulator> = {};
  for (const calc of listTeamStatistics()) {
    const raw = statistics.stats[calc.id]?.raw ?? null;
    const denominator = percentageDenominators[calc.id]?.(ctx) ?? 0;
    accumulators[calc.id] = { numerator: denominator ? (raw ?? 0) * denominator / 100 : raw ?? 0, denominator, measurable: raw == null ? 0 : 1 };
  }
  // A zero-denominator match may still contribute saves to a combined rate.
  accumulators.save_rate.numerator = statistics.stats.saves?.raw ?? 0;
  // Retain unrounded model sums. Summing rounded per-match xG silently changes
  // the result at season level; rounding belongs only in finalization.
  const ownShots = dedupeShotEvents(ownEvents(ctx.events).filter(isShotAttempt) as unknown as XgEvent[]);
  const ownValued = ownShots.filter(s => (s.x_start != null && s.y_start != null) || s.event_type === "penalty").length;
  const values = shotsWithXG(ownShots);
  const total = values.reduce((sum, s) => sum + (s.xg.xg ?? 0), 0);
  const penalty = values.filter(s => s.xg.isPenalty && s.xg.xg != null);
  const penaltyTotal = penalty.reduce((sum, s) => sum + (s.xg.xg ?? 0), 0);
  const againstShots = opponentEvents(ctx.events).filter(isShotAttempt) as unknown as XgEvent[];
  const againstTotal = shotsWithXG(againstShots).reduce((sum, s) => sum + (s.xg.xg ?? 0), 0);
  const set = (id: string, numerator: number, denominator: number, measurable: number) => { accumulators[id] = { numerator, denominator, measurable }; };
  set("xg_for", total, 0, ownValued);
  set("npxg_for", total - penaltyTotal, 0, ownValued);
  set("penalty_xg_for", penaltyTotal, 0, ownValued);
  set("xg_against", againstTotal, 0, againstShots.length);
  set("xg_per_shot", total, ownValued, ownValued);
  set("npxg_per_shot", total - penaltyTotal, ownValued - penalty.length, ownValued);
  set("goals_minus_xg", (statistics.stats.goals_scored_from_shots?.raw ?? 0) - total, 0, ownValued);
  return { match, statistics, accumulators };
}

export function mergeTeamMatchRollups(rows: readonly TeamMatchRollup[]) {
  if (rows.length === 0) {
    const engine = createTeamStatisticsEngine({ matches: [], events: [], participations: [] });
    return { stats: engine.getTeamStatistics(), perMatch: [] };
  }
  const minutes = rows.reduce((n, row) => n + (row.match.duration_minutes ?? 90), 0);
  const stats: TeamStatisticSet = {};
  const roundedXg = new Set(["xg_for", "npxg_for", "penalty_xg_for", "xg_against", "goals_minus_xg"]);
  for (const calc of listTeamStatistics()) {
    const sums = rows.reduce((s, row) => {
      const a = row.accumulators[calc.id];
      if (!a) throw new Error(`Rebuild the rollup for ${calc.id}`);
      return { numerator: s.numerator + a.numerator, denominator: s.denominator + a.denominator, measurable: s.measurable + a.measurable };
    }, { numerator: 0, denominator: 0, measurable: 0 });
    let raw: number | null;
    if (percentageDenominators[calc.id]) {
      raw = sums.denominator > 0 ? sums.numerator * 100 / sums.denominator : ["pass_accuracy", "shot_accuracy", "win_percentage"].includes(calc.id) ? 0 : null;
    } else if (calc.id === "xg_per_shot" || calc.id === "npxg_per_shot") {
      // Canonical xG calculators divide their rounded total by valued shots.
      const numerator = Math.round(sums.numerator * 1000) / 1000;
      raw = sums.denominator > 0 ? numerator / sums.denominator : null;
    } else {
      raw = rows.length > 0 && sums.measurable === 0 ? null : sums.numerator;
      if (roundedXg.has(calc.id)) raw = sums.measurable > 0 ? Math.round(sums.numerator * 1000) / 1000 : null;
    }
    const rates = calc.perMatch !== false;
    stats[calc.id] = { id: calc.id, label: calc.label, category: calc.category, unit: calc.unit, raw, perMatch: rates && rows.length > 0 && raw != null ? raw / rows.length : null, per90: rates && minutes > 0 && raw != null ? raw * 90 / minutes : null, sample: { matches: rows.length } };
  }
  return { stats, perMatch: [...rows].sort((a, b) => a.match.kickoff_at.localeCompare(b.match.kickoff_at)).map(row => row.statistics) };
}