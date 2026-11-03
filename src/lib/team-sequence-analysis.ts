// Phase 8.4 — Team-level sequence & build-up analysis.
//
// This module NEVER reconstructs sequences: it consumes the output of the
// shared Sequence Engine (`reconstructSequences` via `buildSequenceDataset`)
// and the shared roll-up (`aggregateSequences`). It only:
//   1. resolves which matches are in scope (season / competition / venue /
//      date range / explicit match), and
//   2. applies the shared `SequenceFilter` (type, start zone, outcome, player),
//   3. derives team-level views the shared aggregate does not already expose
//      (start-zone distribution, outcome by start zone, build-up patterns).
//
// Honesty rules inherited from the engine and kept here:
//   * Partial possessions (unknown start) count in volume, never in start-based
//     comparisons.
//   * Timing-dependent verdicts (fast attacks, tempo, duration) stay gated
//     behind the aggregate's timing reliability — never shown as a bare number.
//   * Nothing is inferred: an unmeasurable rate is null.

import {
  aggregateSequences,
  filterSequences,
  groupProfile,
  measure,
  type ChannelCounts,
  type MatchSequence,
  type Measure,
  type MetricReliability,
  type SequenceAggregate,
  type SequenceEndReason,
  type SequenceFilter,
  type SequenceGroupProfile,
  type SequenceMatchContext,
  type SequenceOutcome,
  type SequenceType,
  type ZoneCounts,
  type ZoneKey,
} from "@/lib/sequences";
import type { PitchThird } from "@/lib/pitch-orientation";

// -- Match scope -----------------------------------------------------------

/** Only matches that were actually played can carry team analysis. */
export const PLAYED_MATCH_STATUSES: readonly string[] = ["completed", "finished", "played"];

export interface TeamSequenceMatchScopeRow {
  id: string;
  season_id?: string | null;
  competition_type?: string | null;
  venue_type?: string | null;
  kickoff_at?: string | null;
  status?: string | null;
}

export interface TeamSequenceScope {
  seasonId?: string;
  /** Competition kinds to keep (league / cup / friendly / …). */
  competitionTypes?: readonly string[];
  /** "home" | "away"; omitted means both. */
  venue?: "home" | "away";
  /** Inclusive ISO dates (YYYY-MM-DD). */
  dateFrom?: string;
  dateTo?: string;
  /** A single match, when the coach drills into one game. */
  matchId?: string;
  /** Several hand-picked matches. */
  matchIds?: readonly string[];
  /** Include matches that were never marked as played. Off by default. */
  includeUnplayed?: boolean;
}

export function selectScopedMatchIds(
  matches: readonly TeamSequenceMatchScopeRow[],
  scope: TeamSequenceScope = {},
): string[] {
  return matches
    .filter((m) => {
      if (!scope.includeUnplayed) {
        const status = (m.status ?? "").toLowerCase();
        if (!PLAYED_MATCH_STATUSES.includes(status)) return false;
      }
      if (scope.matchId && m.id !== scope.matchId) return false;
      if (scope.matchIds && !scope.matchIds.includes(m.id)) return false;
      if (scope.seasonId && m.season_id !== scope.seasonId) return false;
      if (
        scope.competitionTypes?.length &&
        !scope.competitionTypes.includes((m.competition_type ?? "").toLowerCase())
      )
        return false;
      if (scope.venue && (m.venue_type ?? "").toLowerCase() !== scope.venue) return false;
      const day = (m.kickoff_at ?? "").slice(0, 10);
      if (scope.dateFrom && (!day || day < scope.dateFrom)) return false;
      if (scope.dateTo && (!day || day > scope.dateTo)) return false;
      return true;
    })
    .map((m) => m.id);
}

// -- Derived team views ----------------------------------------------------

export type TeamSequenceGroupKey =
  | "build_up"
  | "gk_build_up"
  | "defensive_third_build_up"
  | "midfield_progression"
  | "direct_attack"
  | "transition"
  | "restart"
  | "long_possession";

export interface TeamSequenceGroup {
  key: TeamSequenceGroupKey;
  label: string;
  /** What the group means, so no page invents its own definition. */
  definition: string;
  profile: SequenceGroupProfile;
}

export interface StartZoneRow {
  zone: ZoneKey;
  label: string;
  sequences: number;
  finalThirdEntries: number;
  boxEntries: number;
  shots: number;
  goals: number;
  shotRate: Measure;
  goalRate: Measure;
}

export interface FastAttackReport {
  /** Sequences the engine judged fast. Only meaningful when gated is false. */
  count: number;
  /** Sequences where a tempo verdict was possible at all. */
  measurable: number;
  reliability: MetricReliability;
  /** true → timing quality is insufficient, so the number must be withheld. */
  gated: boolean;
}

export interface BuildUpPatterns {
  /** Build-up sequences whose reach could be measured. */
  measurable: number;
  successes: number;
  failures: number;
  successRate: Measure;
  /** How successful build-ups finished. */
  successOutcomes: Partial<Record<SequenceOutcome, number>>;
  /** Why unsuccessful build-ups stopped. */
  failureReasons: Partial<Record<SequenceEndReason, number>>;
}

export interface TeamSequenceAnalysis {
  /** The scoped, filtered sequences — the exact population every number uses. */
  sequences: MatchSequence[];
  /** Matches that contributed at least one sequence. */
  matches: number;
  aggregate: SequenceAggregate;
  /** Start-zone distribution over ALL sequences (partial included). */
  startZones: ZoneCounts;
  /** Start-zone distribution over complete sequences only. */
  completeStartZones: ZoneCounts;
  startZoneRows: StartZoneRow[];
  groups: TeamSequenceGroup[];
  fastAttacks: FastAttackReport;
  buildUp: BuildUpPatterns;
  finalThirdChannels: ChannelCounts;
  boxEntryChannels: ChannelCounts;
}

const ZONE_LABEL: Record<ZoneKey, string> = {
  defensive: "Defensive third",
  middle: "Middle third",
  attacking: "Final third",
  unknown: "Not tagged",
};

export const START_ZONE_KEYS: readonly ZoneKey[] = [
  "defensive",
  "middle",
  "attacking",
  "unknown",
];

const GROUP_DEFS: readonly {
  key: TeamSequenceGroupKey;
  label: string;
  definition: string;
  test: (s: MatchSequence) => boolean;
}[] = [
  {
    key: "build_up",
    label: "Build-up",
    definition: "Possession constructed from our own half (engine type build_up).",
    test: (s) => s.sequence_type === "build_up",
  },
  {
    key: "gk_build_up",
    label: "Goalkeeper build-up",
    definition: "Build-up that started with a tagged goalkeeper restart or claim.",
    test: (s) => s.sequence_type === "gk_build_up",
  },
  {
    key: "defensive_third_build_up",
    label: "Defensive-third build-up",
    definition: "Any sequence whose first tagged action was in our defensive third.",
    test: (s) => s.metrics.startThird === "defensive",
  },
  {
    key: "midfield_progression",
    label: "Midfield progression",
    definition: "Sequences the engine classified as midfield progression.",
    test: (s) => s.sequence_type === "midfield_progression",
  },
  {
    key: "direct_attack",
    label: "Direct attacks",
    definition: "Few actions, straight into the final third (engine type direct_attack).",
    test: (s) => s.sequence_type === "direct_attack",
  },
  {
    key: "transition",
    label: "Transition attacks",
    definition: "Started from a regain or a won ball (transition_to_attack, regain_to_attack).",
    test: (s) =>
      s.sequence_type === "transition_to_attack" || s.sequence_type === "regain_to_attack",
  },
  {
    key: "restart",
    label: "Restart build-up",
    definition: "Started from our own tagged restart (throw-in, goal kick, free kick, corner).",
    test: (s) => s.sequence_type === "restart_build_up",
  },
  {
    key: "long_possession",
    label: "Long possessions",
    definition: "Sequences the engine classified as long possession.",
    test: (s) => s.sequence_type === "long_possession",
  },
];

const BUILD_UP_GROUP: readonly SequenceType[] = ["build_up", "gk_build_up", "restart_build_up"];

function emptyZones(): ZoneCounts {
  return { defensive: 0, middle: 0, attacking: 0, unknown: 0 };
}

function zoneKey(t: PitchThird | null): ZoneKey {
  return t ?? "unknown";
}

function startZoneRows(sequences: readonly MatchSequence[]): StartZoneRow[] {
  const rows = new Map<
    ZoneKey,
    { sequences: number; ft: number; box: number; shots: number; goals: number }
  >();
  for (const key of START_ZONE_KEYS) {
    rows.set(key, { sequences: 0, ft: 0, box: 0, shots: 0, goals: 0 });
  }
  for (const s of sequences) {
    const row = rows.get(zoneKey(s.metrics.startThird))!;
    row.sequences++;
    if (s.metrics.finalThirdEntry === true) row.ft++;
    if (s.metrics.boxEntry === true) row.box++;
    if (s.metrics.shots > 0) row.shots++;
    if (s.metrics.goals > 0) row.goals++;
  }
  return START_ZONE_KEYS.map((zone) => {
    const r = rows.get(zone)!;
    return {
      zone,
      label: ZONE_LABEL[zone],
      sequences: r.sequences,
      finalThirdEntries: r.ft,
      boxEntries: r.box,
      shots: r.shots,
      goals: r.goals,
      shotRate: measure(r.shots, r.sequences),
      goalRate: measure(r.goals, r.sequences),
    };
  });
}

function fastAttackReport(
  sequences: readonly MatchSequence[],
  aggregate: SequenceAggregate,
): FastAttackReport {
  let count = 0;
  let measurable = 0;
  for (const s of sequences) {
    if (s.fast_attack === null) continue;
    measurable++;
    if (s.fast_attack) count++;
  }
  const reliability = aggregate.timing.fastAttack;
  return {
    count,
    measurable,
    reliability,
    gated: reliability === "insufficient_data" || measurable === 0,
  };
}

function buildUpPatterns(sequences: readonly MatchSequence[]): BuildUpPatterns {
  const types = new Set<SequenceType>(BUILD_UP_GROUP);
  const successOutcomes: Partial<Record<SequenceOutcome, number>> = {};
  const failureReasons: Partial<Record<SequenceEndReason, number>> = {};
  let measurable = 0;
  let successes = 0;
  let failures = 0;

  for (const s of sequences) {
    const isBuildUp = types.has(s.sequence_type) || s.metrics.startThird === "defensive";
    if (!isBuildUp) continue;
    // Reaching the final third is the canonical build-up success criterion and
    // is only asked where the engine could measure it.
    if (s.metrics.finalThirdEntry === null) continue;
    measurable++;
    if (s.metrics.finalThirdEntry) {
      successes++;
      successOutcomes[s.outcome] = (successOutcomes[s.outcome] ?? 0) + 1;
    } else {
      failures++;
      failureReasons[s.end_reason] = (failureReasons[s.end_reason] ?? 0) + 1;
    }
  }

  return {
    measurable,
    successes,
    failures,
    successRate: measure(successes, measurable),
    successOutcomes,
    failureReasons,
  };
}

export interface TeamSequenceAnalysisInput {
  sequences: readonly MatchSequence[];
  contexts: readonly SequenceMatchContext[];
  matches: readonly TeamSequenceMatchScopeRow[];
  scope?: TeamSequenceScope;
  /** Shared engine filter: types, start zones, outcomes, players, and so on. */
  filter?: SequenceFilter;
}

export function analyseTeamSequences(input: TeamSequenceAnalysisInput): TeamSequenceAnalysis {
  const scopedIds = new Set(selectScopedMatchIds(input.matches, input.scope));
  const inScope = input.sequences.filter((s) => !!s.match_id && scopedIds.has(s.match_id));
  const sequences = filterSequences(inScope, input.filter);

  const contexts = input.contexts.filter((c) => scopedIds.has(c.matchId));
  const aggregate = aggregateSequences(sequences, contexts);

  const startZones = emptyZones();
  const completeStartZones = emptyZones();
  for (const s of sequences) {
    const key = zoneKey(s.metrics.startThird);
    startZones[key]++;
    if (s.startKnown) completeStartZones[key]++;
  }

  return {
    sequences,
    matches: new Set(sequences.map((s) => s.match_id).filter(Boolean)).size,
    aggregate,
    startZones,
    completeStartZones,
    startZoneRows: startZoneRows(sequences),
    groups: GROUP_DEFS.map((g) => ({
      key: g.key,
      label: g.label,
      definition: g.definition,
      profile: groupProfile(sequences.filter(g.test), sequences.length),
    })),
    fastAttacks: fastAttackReport(sequences, aggregate),
    buildUp: buildUpPatterns(sequences),
    finalThirdChannels: aggregate.progression.finalThirdChannels,
    boxEntryChannels: aggregate.progression.boxEntryChannels,
  };
}

export { ZONE_LABEL };
