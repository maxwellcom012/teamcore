// Team-level sequence view model — Phase 7.4, rebuilt on the Phase 7.9
// shared aggregation layer.
//
// This file no longer calculates anything: it adapts `aggregateSequences`
// (the single reusable roll-up over Sequence Engine output) into the shape the
// existing Team Profile view renders. Every number therefore comes from one
// calculator, shared with Match Analysis, Sequence Workspace, Player Profile
// and Reports.

import type { MatchSequence, SequenceStartReason, SequenceSummary } from "@/lib/sequences";
import { aggregateSequences, type SequenceAggregate } from "@/lib/sequences";

export interface TeamSequenceEntryStats {
  /** Sequences whose final-third reach was actually measurable. */
  measurableFinalThird: number;
  finalThirdEntries: number;
  measurableBox: number;
  boxEntries: number;
  finalThirdRate: number | null;
  boxRate: number | null;
}

export interface TeamSequenceShootingStats {
  sequencesWithShot: number;
  sequencesWithShotOnTarget: number;
  sequencesWithGoal: number;
  shots: number;
  shotsOnTarget: number;
  goals: number;
  /** Goals per shot attempt, or null when no shot was taken. */
  goalPerShotRate: number | null;
  /** Sequences ending in a shot, over all sequences. */
  shotRate: number | null;
}

export interface TeamSequenceProgressionStats {
  avgEvents: number | null;
  avgPasses: number | null;
  progressiveActions: number;
  completeConsidered: number;
}

export interface TeamSequencePlayerStat {
  playerId: string;
  count: number;
}

export interface TeamSequenceMatchRow {
  matchId: string;
  label: string;
  competition: string | null;
  total: number;
  complete: number;
  partial: number;
  shots: number;
  goals: number;
  finalThirdEntries: number;
  boxEntries: number;
}

export interface TeamSequenceAggregate {
  matchesWithSequences: number;
  summary: SequenceSummary;
  /** Start-reason mix over complete sequences only. */
  byStartReason: Partial<Record<SequenceStartReason, number>>;
  entries: TeamSequenceEntryStats;
  shooting: TeamSequenceShootingStats;
  progression: TeamSequenceProgressionStats;
  topStarters: TeamSequencePlayerStat[];
  topFinishers: TeamSequencePlayerStat[];
  perMatch: TeamSequenceMatchRow[];
  withReliableTiming: number;
  withheldTiming: number;
  /** The full shared aggregate, for surfaces that need more than the summary. */
  full: SequenceAggregate;
}

export function aggregateTeamSequences(
  sequences: readonly MatchSequence[],
  matchLabels: Map<string, { label: string; competition: string | null }>,
): TeamSequenceAggregate {
  const agg = aggregateSequences(
    sequences,
    [...matchLabels.entries()].map(([matchId, meta]) => ({
      matchId,
      label: meta.label,
      competition: meta.competition,
      venue: "unknown" as const,
      kickoffAt: null,
    })),
  );

  let shots = 0;
  let shotsOnTarget = 0;
  let goals = 0;
  let progressiveActions = 0;
  let sequencesWithShot = 0;
  let sequencesWithShotOnTarget = 0;
  let sequencesWithGoal = 0;
  for (const s of sequences) {
    shots += s.metrics.shots;
    shotsOnTarget += s.metrics.shotsOnTarget;
    goals += s.metrics.goals;
    progressiveActions += s.metrics.progressiveActions;
    if (s.metrics.shots > 0) sequencesWithShot++;
    if (s.metrics.shotsOnTarget > 0) sequencesWithShotOnTarget++;
    if (s.metrics.goals > 0) sequencesWithGoal++;
  }

  const complete = sequences.filter((s) => s.startKnown);
  const completeEvents = complete.reduce((n, s) => n + s.metrics.totalEvents, 0);
  const completePasses = complete.reduce((n, s) => n + s.metrics.passes, 0);
  const rate = (n: number, d: number) => (d > 0 ? n / d : null);

  return {
    matchesWithSequences: agg.volume.matches,
    summary: agg.summary,
    byStartReason: agg.byStartReason,
    entries: {
      measurableFinalThird: agg.progression.finalThirdEntries.measurable,
      finalThirdEntries: agg.progression.finalThirdEntries.count,
      measurableBox: agg.progression.boxEntries.measurable,
      boxEntries: agg.progression.boxEntries.count,
      finalThirdRate: agg.progression.finalThirdEntries.value,
      boxRate: agg.progression.boxEntries.value,
    },
    shooting: {
      sequencesWithShot,
      sequencesWithShotOnTarget,
      sequencesWithGoal,
      shots,
      shotsOnTarget,
      goals,
      goalPerShotRate: rate(goals, shots),
      shotRate: agg.attack.sequenceToShotRate.value,
    },
    progression: {
      avgEvents: rate(completeEvents, complete.length),
      avgPasses: rate(completePasses, complete.length),
      progressiveActions,
      completeConsidered: complete.length,
    },
    topStarters: agg.players.starters,
    topFinishers: agg.players.finishers,
    perMatch: agg.trends.perMatch
      .map((r) => ({
        matchId: r.matchId,
        label: r.label,
        competition: r.competition,
        total: r.total,
        complete: r.complete,
        partial: r.partial,
        shots: r.shots,
        goals: r.goals,
        finalThirdEntries: r.finalThirdEntries,
        boxEntries: r.boxEntries,
      }))
      .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label)),
    withReliableTiming: agg.timing.sequencesWithReliableTiming,
    withheldTiming: agg.volume.totalSequences - agg.timing.sequencesWithReliableTiming,
    full: agg,
  };
}
