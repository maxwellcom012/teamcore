// Team-level sequence aggregation — Phase 7.4 (pure, no I/O).
//
// Consumes MatchSequence objects produced by the shared Sequence Engine and
// rolls them up for the Team Profile. It never re-implements sequence logic:
// every number below is a count or a rate over engine output.
//
// Honesty rules inherited from the engine:
//   * partial possessions (unknown start) are counted, never merged into
//     start-based comparisons;
//   * a metric whose denominator is zero is reported as null, never 0%;
//   * timing-dependent verdicts stay unavailable while timing is unreliable.

import type { SequenceSummary } from "@/lib/sequences";
import { summarizeSequences } from "@/lib/sequences";
import type { MatchSequence, SequenceStartReason } from "@/lib/sequences";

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
  /** Averages over complete sequences only — partials have no comparable start. */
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
  /** Timing honesty: how much of the dataset can support tempo metrics. */
  withReliableTiming: number;
  withheldTiming: number;
}

function rate(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

function topPlayers(
  sequences: readonly MatchSequence[],
  pick: (s: MatchSequence) => string | null,
): TeamSequencePlayerStat[] {
  const counts = new Map<string, number>();
  for (const s of sequences) {
    const id = pick(s);
    if (!id) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([playerId, count]) => ({ playerId, count }))
    .sort((a, b) => b.count - a.count || a.playerId.localeCompare(b.playerId));
}

const firstPlayer = (s: MatchSequence) => s.players_involved[0] ?? null;
const lastPlayer = (s: MatchSequence) =>
  s.players_involved[s.players_involved.length - 1] ?? null;

export function aggregateTeamSequences(
  sequences: readonly MatchSequence[],
  matchLabels: Map<string, { label: string; competition: string | null }>,
): TeamSequenceAggregate {
  const summary = summarizeSequences(sequences);

  const byStartReason: Partial<Record<SequenceStartReason, number>> = {};
  let measurableFinalThird = 0;
  let finalThirdEntries = 0;
  let measurableBox = 0;
  let boxEntries = 0;
  let sequencesWithShot = 0;
  let sequencesWithShotOnTarget = 0;
  let sequencesWithGoal = 0;
  let shots = 0;
  let shotsOnTarget = 0;
  let goals = 0;
  let progressiveActions = 0;
  let eventsForComplete = 0;
  let passesForComplete = 0;
  let completeConsidered = 0;

  const perMatchMap = new Map<string, TeamSequenceMatchRow>();

  for (const s of sequences) {
    if (s.startKnown) {
      byStartReason[s.start_reason] = (byStartReason[s.start_reason] ?? 0) + 1;
      eventsForComplete += s.metrics.totalEvents;
      passesForComplete += s.metrics.passes;
      completeConsidered++;
    }

    if (s.metrics.finalThirdEntry !== null) {
      measurableFinalThird++;
      if (s.metrics.finalThirdEntry) finalThirdEntries++;
    }
    if (s.metrics.boxEntry !== null) {
      measurableBox++;
      if (s.metrics.boxEntry) boxEntries++;
    }

    shots += s.metrics.shots;
    shotsOnTarget += s.metrics.shotsOnTarget;
    goals += s.metrics.goals;
    progressiveActions += s.metrics.progressiveActions;
    if (s.metrics.shots > 0) sequencesWithShot++;
    if (s.metrics.shotsOnTarget > 0) sequencesWithShotOnTarget++;
    if (s.metrics.goals > 0) sequencesWithGoal++;

    const id = s.match_id;
    if (id) {
      const meta = matchLabels.get(id) ?? { label: "Match", competition: null };
      const row =
        perMatchMap.get(id) ??
        {
          matchId: id,
          label: meta.label,
          competition: meta.competition,
          total: 0,
          complete: 0,
          partial: 0,
          shots: 0,
          goals: 0,
          finalThirdEntries: 0,
          boxEntries: 0,
        };
      row.total++;
      if (s.startKnown) row.complete++;
      else row.partial++;
      row.shots += s.metrics.shots;
      row.goals += s.metrics.goals;
      if (s.metrics.finalThirdEntry === true) row.finalThirdEntries++;
      if (s.metrics.boxEntry === true) row.boxEntries++;
      perMatchMap.set(id, row);
    }
  }

  const completeSequences = sequences.filter((s) => s.startKnown);

  return {
    matchesWithSequences: perMatchMap.size,
    summary,
    byStartReason,
    entries: {
      measurableFinalThird,
      finalThirdEntries,
      measurableBox,
      boxEntries,
      finalThirdRate: rate(finalThirdEntries, measurableFinalThird),
      boxRate: rate(boxEntries, measurableBox),
    },
    shooting: {
      sequencesWithShot,
      sequencesWithShotOnTarget,
      sequencesWithGoal,
      shots,
      shotsOnTarget,
      goals,
      goalPerShotRate: rate(goals, shots),
      shotRate: rate(sequencesWithShot, sequences.length),
    },
    progression: {
      avgEvents: rate(eventsForComplete, completeConsidered),
      avgPasses: rate(passesForComplete, completeConsidered),
      progressiveActions,
      completeConsidered,
    },
    topStarters: topPlayers(completeSequences, firstPlayer).slice(0, 10),
    topFinishers: topPlayers(completeSequences, lastPlayer).slice(0, 10),
    perMatch: [...perMatchMap.values()].sort(
      (a, b) => b.total - a.total || a.label.localeCompare(b.label),
    ),
    withReliableTiming: summary.withReliableTiming,
    withheldTiming: summary.total - summary.withReliableTiming,
  };
}
