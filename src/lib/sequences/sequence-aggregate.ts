// Phase 7.9 — Sequence aggregation layer (pure, no I/O, own team only).
//
// ONE reusable roll-up over Sequence Engine output. Team Profile, Match
// Analysis, Sequence Workspace, Player Profile and Reports must all consume
// this module: no page may re-derive sequence logic or re-count sequences.
//
// Honesty rules (inherited from the engine, enforced here):
//   * Nothing is inferred. A metric with no measurable sample is null.
//   * Partial possessions (unknown start) are counted in volume but never in
//     start-based comparisons.
//   * Every rate carries a data-quality state: reliable / partial /
//     insufficient_data — so a 100% built on 2 sequences can never read as a
//     coaching conclusion.
//   * Timing-dependent metrics (tempo, duration, fast attack, time to shot)
//     stay unavailable while per-event timestamp quality is insufficient.

import type { PitchThird, Point } from "@/lib/pitch-orientation";
import type {
  MatchSequence,
  PitchChannel,
  SequenceEndReason,
  SequenceOutcome,
  SequenceStartReason,
  SequenceType,
} from "./sequence-types";
import { summarizeSequences, type SequenceSummary } from "./sequence-filters";

// -- Reliability -----------------------------------------------------------

export type MetricReliability = "reliable" | "partial" | "insufficient_data";

/** Minimum measurable sample before a rate may be presented as reliable. */
export const MIN_RELIABLE_SAMPLE = 10;
/** Share of the population that must be measurable before a rate is reliable. */
export const MIN_RELIABLE_COVERAGE = 0.8;
/** Share of sequences that must have trustworthy timing for tempo metrics. */
export const MIN_TIMING_COVERAGE = 0.8;

export interface Measure {
  /** Rate in 0..1, or null when nothing measurable exists. */
  value: number | null;
  /** Numerator: how many sequences actually showed the behaviour. */
  count: number;
  /** Denominator: sequences where the behaviour could be measured at all. */
  measurable: number;
  /** Population considered, including sequences that were not measurable. */
  considered: number;
  reliability: MetricReliability;
}

export function measure(count: number, measurable: number, considered = measurable): Measure {
  const value = measurable > 0 ? count / measurable : null;
  let reliability: MetricReliability = "reliable";
  if (measurable === 0 || measurable < MIN_RELIABLE_SAMPLE) reliability = "insufficient_data";
  else if (considered > 0 && measurable / considered < MIN_RELIABLE_COVERAGE)
    reliability = "partial";
  return { value, count, measurable, considered, reliability };
}

/** An average (not a rate); `value` is in the metric's own unit. */
export function average(total: number, measurable: number, considered = measurable): Measure {
  const m = measure(total, measurable, considered);
  return { ...m, value: measurable > 0 ? total / measurable : null };
}

// -- Inputs ----------------------------------------------------------------

export type MatchVenue = "home" | "away" | "neutral" | "unknown";

export interface SequenceMatchContext {
  matchId: string;
  label: string;
  competition: string | null;
  venue: MatchVenue;
  /** ISO kickoff, used only for ordering matches in trends. */
  kickoffAt: string | null;
}

export const UNKNOWN_MATCH_CONTEXT = (matchId: string): SequenceMatchContext => ({
  matchId,
  label: "Match",
  competition: null,
  venue: "unknown",
  kickoffAt: null,
});

// -- Output shapes ---------------------------------------------------------

export type ZoneKey = PitchThird | "unknown";
export type ChannelKey = PitchChannel | "unknown";

export type ZoneCounts = Record<ZoneKey, number>;
export type ChannelCounts = Record<ChannelKey, number>;

export interface SequenceVolume {
  totalSequences: number;
  completeSequences: number;
  partialSequences: number;
  matches: number;
  sequencesPerMatch: Measure;
  avgEventsPerSequence: Measure;
  avgPassesPerSequence: Measure;
}

export interface SequenceGroupProfile {
  /** Sequences in this group. */
  sequences: number;
  /** Share of the whole population. */
  share: Measure;
  startZones: ZoneCounts;
  endZones: ZoneCounts;
  finalThirdEntryRate: Measure;
  boxEntryRate: Measure;
  shotRate: Measure;
  goalRate: Measure;
}

export interface SequenceProgression {
  /** Sequences that started defensive and crossed at least one third line. */
  middleThirdProgression: Measure;
  finalThirdEntries: Measure;
  boxEntries: Measure;
  /** Sequences containing at least one tagged progressive action. */
  progressiveSequences: Measure;
  /** Which channel the final-third entry travelled through. */
  finalThirdChannels: ChannelCounts;
  boxEntryChannels: ChannelCounts;
}

export interface SequenceAttackDevelopment {
  directAttacks: number;
  transitionAttacks: number;
  restartAttacks: number;
  sequenceToShotRate: Measure;
  sequenceToGoalRate: Measure;
}

export interface SequenceSpatialPoint {
  sequenceId: string;
  matchId: string | null;
  type: SequenceType;
  outcome: SequenceOutcome;
  point: Point;
}

export interface SequenceSpatialPath {
  sequenceId: string;
  matchId: string | null;
  start: Point;
  end: Point;
  reachedFinalThird: boolean;
  reachedBox: boolean;
}

export interface SequenceSpatialTrends {
  startPoints: SequenceSpatialPoint[];
  endPoints: SequenceSpatialPoint[];
  buildUpPaths: SequenceSpatialPath[];
  transitionStartPoints: SequenceSpatialPoint[];
  /**
   * Where possession actually died: the last tagged point of sequences that
   * ended in a loss (turnover, unsuccessful action, offside, foul against us).
   * Retained / period-end / gap endings are excluded — they are not losses.
   */
  lossPoints: SequenceSpatialPoint[];
  /** Sequences with at least one untagged coordinate — reported, not hidden. */
  sequencesMissingSpatialData: number;
  spatialCoverage: Measure;
}

/** Count of sequences falling in a bucket, with the bucket's own label. */
export interface SequenceBucket {
  key: string;
  label: string;
  count: number;
}

export interface SequenceDistributions {
  /** Tagged pass attempts per sequence: 1–2 / 3–4 / 5–6 / 7+ (0 kept apart). */
  passesPerSequence: SequenceBucket[];
  /**
   * Own on-ball actions used to reach the final third: 1–3 / 4–6 / 7+.
   * Sequences that never entered it are reported separately, never as "many".
   */
  actionsToFinalThird: SequenceBucket[];
  sequencesReachingFinalThird: Measure;
  /** Average ground gained toward goal, in normalized pitch-length units. */
  avgProgressionDistance: Measure;
  /** Average forward progress ÷ travelled path (0..1). */
  avgVerticality: Measure;
}

/**
 * What actually happened AFTER a final-third entry. One definition, used by
 * every page: the population is sequences that entered the final third.
 */
export interface FinalThirdEntryQuality {
  channel: ChannelKey;
  entries: number;
  reachedBox: number;
  shots: number;
  goals: number;
  /** Entries whose sequence ended in a loss without reaching the box. */
  lostBeforeBox: number;
  boxRate: Measure;
  shotRate: Measure;
  goalRate: Measure;
  lossRate: Measure;
}

export interface SequencePlayerCount {
  playerId: string;
  count: number;
}

/** How much of the team's sequence play a player is actually part of. */
export interface SequenceInvolvement {
  playerId: string;
  sequences: number;
  progressiveSequences: number;
  shotProducingSequences: number;
}

export interface SequenceMatchTrendRow extends SequenceMatchContext {
  total: number;
  complete: number;
  partial: number;
  events: number;
  passes: number;
  finalThirdEntries: number;
  boxEntries: number;
  shots: number;
  goals: number;
  shotRate: Measure;
  goalRate: Measure;
}

export interface SequenceTrendSlice {
  key: string;
  label: string;
  matches: number;
  sequences: number;
  shotRate: Measure;
  goalRate: Measure;
  finalThirdEntryRate: Measure;
  boxEntryRate: Measure;
}

export interface SequenceTrends {
  perMatch: SequenceMatchTrendRow[];
  /** Recent form vs the whole dataset, when enough matches exist. */
  recent: SequenceTrendSlice | null;
  season: SequenceTrendSlice;
  byVenue: SequenceTrendSlice[];
  byCompetition: SequenceTrendSlice[];
}

export interface SequenceTimingReliability {
  sequencesWithReliableTiming: number;
  coverage: Measure;
  /** Explicitly unavailable while coverage is insufficient. */
  tempo: MetricReliability;
  duration: MetricReliability;
  fastAttack: MetricReliability;
  timeToShot: MetricReliability;
  note: string;
}

export interface SequenceAggregate {
  summary: SequenceSummary;
  volume: SequenceVolume;
  buildUp: SequenceGroupProfile;
  progression: SequenceProgression;
  attack: SequenceAttackDevelopment;
  /** Counts per engine outcome; every outcome key is always present. */
  outcomes: Record<SequenceOutcome, number>;
  /** Convenience roll-ups over `outcomes`, not new definitions. */
  outcomeGroups: {
    retainedOrStopped: number;
    turnovers: number;
    offsides: number;
    fouls: number;
    shotsAny: number;
    goals: number;
  };
  byStartReason: Partial<Record<SequenceStartReason, number>>;
  byEndReason: Partial<Record<SequenceEndReason, number>>;
  byType: Partial<Record<SequenceType, number>>;
  spatial: SequenceSpatialTrends;
  distributions: SequenceDistributions;
  /** Final-third entry quality, per channel plus an "all" row first. */
  finalThirdQuality: FinalThirdEntryQuality[];
  players: {
    starters: SequencePlayerCount[];
    finishers: SequencePlayerCount[];
    involvement: SequenceInvolvement[];
  };
  trends: SequenceTrends;
  timing: SequenceTimingReliability;
  /** How many sequences carried a video window good enough for review. */
  videoReviewable: Measure;
}

// -- Group definitions (single source, no page-level variants) --------------

/**
 * End reasons that mean WE gave the ball away. `period_end`, `possession_gap`,
 * `restart_by_us` and `ambiguous_transition` are NOT losses — they are the
 * tagging running out, and counting them as losses would invent turnovers.
 */
export const LOSS_END_REASONS: ReadonlySet<SequenceEndReason> = new Set<SequenceEndReason>([
  "turnover_lost",
  "unsuccessful_action",
  "offside",
  "foul_committed",
]);

export const BUILD_UP_TYPES: readonly SequenceType[] = ["build_up", "gk_build_up"];
export const TRANSITION_TYPES: readonly SequenceType[] = [
  "transition_to_attack",
  "regain_to_attack",
];
export const RESTART_TYPES: readonly SequenceType[] = ["restart_build_up"];
export const DIRECT_TYPES: readonly SequenceType[] = ["direct_attack"];

const ALL_OUTCOMES: readonly SequenceOutcome[] = [
  "goal",
  "shot_on_target",
  "shot",
  "box_entry",
  "final_third_entry",
  "progression",
  "retained",
  "stopped",
  "turnover",
  "unsuccessful_final_action",
  "offside",
  "foul",
];

const emptyZones = (): ZoneCounts => ({ defensive: 0, middle: 0, attacking: 0, unknown: 0 });
const emptyChannels = (): ChannelCounts => ({ left: 0, central: 0, right: 0, unknown: 0 });

const zoneKey = (t: PitchThird | null): ZoneKey => t ?? "unknown";
const channelKey = (c: PitchChannel | null): ChannelKey => c ?? "unknown";

// -- Group profile ---------------------------------------------------------

export function groupProfile(
  group: readonly MatchSequence[],
  population: number,
): SequenceGroupProfile {
  const startZones = emptyZones();
  const endZones = emptyZones();
  let measurableFinalThird = 0;
  let finalThird = 0;
  let measurableBox = 0;
  let box = 0;
  let withShot = 0;
  let withGoal = 0;

  for (const s of group) {
    startZones[zoneKey(s.metrics.startThird)]++;
    endZones[zoneKey(s.metrics.endThird)]++;
    if (s.metrics.finalThirdEntry !== null) {
      measurableFinalThird++;
      if (s.metrics.finalThirdEntry) finalThird++;
    }
    if (s.metrics.boxEntry !== null) {
      measurableBox++;
      if (s.metrics.boxEntry) box++;
    }
    if (s.metrics.shots > 0) withShot++;
    if (s.metrics.goals > 0) withGoal++;
  }

  return {
    sequences: group.length,
    share: measure(group.length, population),
    startZones,
    endZones,
    finalThirdEntryRate: measure(finalThird, measurableFinalThird, group.length),
    boxEntryRate: measure(box, measurableBox, group.length),
    shotRate: measure(withShot, group.length),
    goalRate: measure(withGoal, group.length),
  };
}

const FT_CHANNEL_ORDER: readonly ChannelKey[] = ["left", "central", "right", "unknown"];

/**
 * Final-third entry quality rows: an "all" row first, then one per channel that
 * actually has entries. Rates are measured over ENTRIES, never over sequences.
 */
function buildFinalThirdQuality(
  raw: ReadonlyMap<
    ChannelKey,
    { entries: number; box: number; shots: number; goals: number; lost: number }
  >,
): FinalThirdEntryQuality[] {
  const row = (channel: ChannelKey, v: { entries: number; box: number; shots: number; goals: number; lost: number }) => ({
    channel,
    entries: v.entries,
    reachedBox: v.box,
    shots: v.shots,
    goals: v.goals,
    lostBeforeBox: v.lost,
    boxRate: measure(v.box, v.entries),
    shotRate: measure(v.shots, v.entries),
    goalRate: measure(v.goals, v.entries),
    lossRate: measure(v.lost, v.entries),
  });

  const all = { entries: 0, box: 0, shots: 0, goals: 0, lost: 0 };
  for (const v of raw.values()) {
    all.entries += v.entries;
    all.box += v.box;
    all.shots += v.shots;
    all.goals += v.goals;
    all.lost += v.lost;
  }

  const rows: FinalThirdEntryQuality[] = [{ ...row("unknown", all), channel: "unknown" }];
  // The "all" row keeps channel "unknown" only as a placeholder key; consumers
  // read it positionally as the total. Channel rows follow in pitch order.
  for (const channel of FT_CHANNEL_ORDER) {
    const v = raw.get(channel);
    if (v && v.entries > 0) rows.push(row(channel, v));
  }
  return rows;
}

function playerCounts(
  sequences: readonly MatchSequence[],
  pick: (s: MatchSequence) => string | null,
  limit: number,
): SequencePlayerCount[] {
  const counts = new Map<string, number>();
  for (const s of sequences) {
    const id = pick(s);
    if (!id) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([playerId, count]) => ({ playerId, count }))
    .sort((a, b) => b.count - a.count || a.playerId.localeCompare(b.playerId))
    .slice(0, limit);
}

function slice(
  key: string,
  label: string,
  sequences: readonly MatchSequence[],
  matches: number,
): SequenceTrendSlice {
  const profile = groupProfile(sequences, sequences.length);
  return {
    key,
    label,
    matches,
    sequences: sequences.length,
    shotRate: profile.shotRate,
    goalRate: profile.goalRate,
    finalThirdEntryRate: profile.finalThirdEntryRate,
    boxEntryRate: profile.boxEntryRate,
  };
}

function groupBy(
  sequences: readonly MatchSequence[],
  contexts: Map<string, SequenceMatchContext>,
  key: (c: SequenceMatchContext) => string | null,
  label: (k: string) => string,
): SequenceTrendSlice[] {
  const buckets = new Map<string, { seqs: MatchSequence[]; matches: Set<string> }>();
  for (const s of sequences) {
    if (!s.match_id) continue;
    const ctx = contexts.get(s.match_id) ?? UNKNOWN_MATCH_CONTEXT(s.match_id);
    const k = key(ctx);
    if (!k) continue;
    const bucket = buckets.get(k) ?? { seqs: [], matches: new Set<string>() };
    bucket.seqs.push(s);
    bucket.matches.add(s.match_id);
    buckets.set(k, bucket);
  }
  return [...buckets.entries()]
    .map(([k, b]) => slice(k, label(k), b.seqs, b.matches.size))
    .sort((a, b) => b.sequences - a.sequences || a.label.localeCompare(b.label));
}

/** How many most-recent matches form the "recent form" slice. */
export const RECENT_MATCH_WINDOW = 5;

export interface AggregateOptions {
  /** Matches to treat as recent form. Defaults to RECENT_MATCH_WINDOW. */
  recentWindow?: number;
  /** How many players to keep in the starter/finisher lists. */
  playerLimit?: number;
}

export function aggregateSequences(
  sequences: readonly MatchSequence[],
  matchContexts: readonly SequenceMatchContext[] = [],
  options: AggregateOptions = {},
): SequenceAggregate {
  const recentWindow = options.recentWindow ?? RECENT_MATCH_WINDOW;
  const playerLimit = options.playerLimit ?? 10;
  const contexts = new Map(matchContexts.map((c) => [c.matchId, c]));

  const summary = summarizeSequences(sequences);
  const total = sequences.length;
  const complete = sequences.filter((s) => s.startKnown);

  const outcomes = Object.fromEntries(ALL_OUTCOMES.map((o) => [o, 0])) as Record<
    SequenceOutcome,
    number
  >;
  const byStartReason: Partial<Record<SequenceStartReason, number>> = {};
  const byEndReason: Partial<Record<SequenceEndReason, number>> = {};
  const byType: Partial<Record<SequenceType, number>> = {};

  const finalThirdChannels = emptyChannels();
  const boxEntryChannels = emptyChannels();

  let measurableProgressionStart = 0;
  let middleProgression = 0;
  let measurableFinalThird = 0;
  let finalThirdEntries = 0;
  let measurableBox = 0;
  let boxEntries = 0;
  let progressiveSequences = 0;
  let withShot = 0;
  let withGoal = 0;
  let events = 0;
  let passes = 0;
  let missingSpatial = 0;
  let reliableTiming = 0;
  let videoReviewable = 0;

  const startPoints: SequenceSpatialPoint[] = [];
  const endPoints: SequenceSpatialPoint[] = [];
  const lossPoints: SequenceSpatialPoint[] = [];
  const buildUpPaths: SequenceSpatialPath[] = [];
  const transitionStartPoints: SequenceSpatialPoint[] = [];
  const perMatch = new Map<string, SequenceMatchTrendRow & { _seqs: MatchSequence[] }>();

  const buildUpSet = new Set(BUILD_UP_TYPES);
  const transitionSet = new Set(TRANSITION_TYPES);

  // Distributions and final-third quality: same population, one pass.
  const passBuckets = { b0: 0, b1_2: 0, b3_4: 0, b5_6: 0, b7: 0 };
  const ftaBuckets = { b1_3: 0, b4_6: 0, b7: 0, notReached: 0 };
  let progressionTotal = 0;
  let progressionMeasurable = 0;
  let verticalityTotal = 0;
  let verticalityMeasurable = 0;
  const ftQuality = new Map<
    ChannelKey,
    { entries: number; box: number; shots: number; goals: number; lost: number }
  >();
  const involvement = new Map<string, SequenceInvolvement>();

  for (const s of sequences) {
    outcomes[s.outcome] = (outcomes[s.outcome] ?? 0) + 1;
    byEndReason[s.end_reason] = (byEndReason[s.end_reason] ?? 0) + 1;
    byType[s.sequence_type] = (byType[s.sequence_type] ?? 0) + 1;
    if (s.startKnown) byStartReason[s.start_reason] = (byStartReason[s.start_reason] ?? 0) + 1;

    events += s.metrics.totalEvents;
    passes += s.metrics.passes;
    if (s.metrics.missingSpatialData) missingSpatial++;
    if (s.metrics.timingReliable) reliableTiming++;
    if (s.video.status === "available") videoReviewable++;
    if (s.metrics.progressiveActions > 0) progressiveSequences++;
    if (s.metrics.shots > 0) withShot++;
    if (s.metrics.goals > 0) withGoal++;

    if (s.metrics.startThird === "defensive" && s.metrics.thirdsEntered !== null) {
      measurableProgressionStart++;
      if (s.metrics.thirdsEntered >= 1) middleProgression++;
    }
    if (s.metrics.finalThirdEntry !== null) {
      measurableFinalThird++;
      if (s.metrics.finalThirdEntry) {
        finalThirdEntries++;
        finalThirdChannels[channelKey(s.metrics.finalThirdChannel ?? s.metrics.entryChannel)]++;
      }
    }

    // -- Distributions ------------------------------------------------------
    const p = s.metrics.passes;
    if (p === 0) passBuckets.b0++;
    else if (p <= 2) passBuckets.b1_2++;
    else if (p <= 4) passBuckets.b3_4++;
    else if (p <= 6) passBuckets.b5_6++;
    else passBuckets.b7++;

    const a = s.metrics.actionsToFinalThird;
    if (a === null) ftaBuckets.notReached++;
    else if (a <= 3) ftaBuckets.b1_3++;
    else if (a <= 6) ftaBuckets.b4_6++;
    else ftaBuckets.b7++;

    if (s.metrics.progressionDistance !== null) {
      progressionMeasurable++;
      progressionTotal += s.metrics.progressionDistance;
    }
    if (s.metrics.verticality !== null) {
      verticalityMeasurable++;
      verticalityTotal += s.metrics.verticality;
    }

    // -- Final-third entry quality -----------------------------------------
    if (s.metrics.finalThirdEntry === true) {
      const key = channelKey(s.metrics.finalThirdChannel ?? s.metrics.entryChannel);
      const row = ftQuality.get(key) ?? { entries: 0, box: 0, shots: 0, goals: 0, lost: 0 };
      row.entries++;
      if (s.metrics.boxEntry === true) row.box++;
      if (s.metrics.shots > 0) row.shots++;
      if (s.metrics.goals > 0) row.goals++;
      if (s.metrics.boxEntry !== true && LOSS_END_REASONS.has(s.end_reason)) row.lost++;
      ftQuality.set(key, row);
    }

    // -- Player involvement -------------------------------------------------
    for (const playerId of new Set(s.players_involved)) {
      const row =
        involvement.get(playerId) ??
        { playerId, sequences: 0, progressiveSequences: 0, shotProducingSequences: 0 };
      row.sequences++;
      if (s.metrics.progressiveActions > 0) row.progressiveSequences++;
      if (s.metrics.shots > 0) row.shotProducingSequences++;
      involvement.set(playerId, row);
    }
    if (s.metrics.boxEntry !== null) {
      measurableBox++;
      if (s.metrics.boxEntry) {
        boxEntries++;
        boxEntryChannels[channelKey(s.metrics.entryChannel)]++;
      }
    }

    const meta = {
      sequenceId: s.sequence_id,
      matchId: s.match_id,
      type: s.sequence_type,
      outcome: s.outcome,
    };
    if (s.metrics.startPoint) {
      startPoints.push({ ...meta, point: s.metrics.startPoint });
      if (transitionSet.has(s.sequence_type)) {
        transitionStartPoints.push({ ...meta, point: s.metrics.startPoint });
      }
    }
    if (s.metrics.endPoint) {
      endPoints.push({ ...meta, point: s.metrics.endPoint });
      if (LOSS_END_REASONS.has(s.end_reason)) {
        lossPoints.push({ ...meta, point: s.metrics.endPoint });
      }
    }
    if (buildUpSet.has(s.sequence_type) && s.metrics.startPoint && s.metrics.endPoint) {
      buildUpPaths.push({
        sequenceId: s.sequence_id,
        matchId: s.match_id,
        start: s.metrics.startPoint,
        end: s.metrics.endPoint,
        reachedFinalThird: s.metrics.finalThirdEntry === true,
        reachedBox: s.metrics.boxEntry === true,
      });
    }

    if (s.match_id) {
      const ctx = contexts.get(s.match_id) ?? UNKNOWN_MATCH_CONTEXT(s.match_id);
      const row =
        perMatch.get(s.match_id) ??
        {
          ...ctx,
          total: 0,
          complete: 0,
          partial: 0,
          events: 0,
          passes: 0,
          finalThirdEntries: 0,
          boxEntries: 0,
          shots: 0,
          goals: 0,
          shotRate: measure(0, 0),
          goalRate: measure(0, 0),
          _seqs: [] as MatchSequence[],
        };
      row.total++;
      if (s.startKnown) row.complete++;
      else row.partial++;
      row.events += s.metrics.totalEvents;
      row.passes += s.metrics.passes;
      if (s.metrics.finalThirdEntry === true) row.finalThirdEntries++;
      if (s.metrics.boxEntry === true) row.boxEntries++;
      row.shots += s.metrics.shots;
      row.goals += s.metrics.goals;
      row._seqs.push(s);
      perMatch.set(s.match_id, row);
    }
  }

  const perMatchRows: SequenceMatchTrendRow[] = [...perMatch.values()]
    .map(({ _seqs, ...row }) => ({
      ...row,
      shotRate: measure(_seqs.filter((s) => s.metrics.shots > 0).length, _seqs.length),
      goalRate: measure(_seqs.filter((s) => s.metrics.goals > 0).length, _seqs.length),
    }))
    .sort((a, b) => {
      const at = a.kickoffAt ? Date.parse(a.kickoffAt) : 0;
      const bt = b.kickoffAt ? Date.parse(b.kickoffAt) : 0;
      return bt - at || a.label.localeCompare(b.label);
    });

  const matches = perMatch.size;
  const recentIds = new Set(perMatchRows.slice(0, recentWindow).map((r) => r.matchId));
  const recentSequences = sequences.filter((s) => s.match_id && recentIds.has(s.match_id));
  const timingCoverage = measure(reliableTiming, total);
  const timingState: MetricReliability =
    timingCoverage.value !== null && timingCoverage.value >= MIN_TIMING_COVERAGE
      ? "partial"
      : "insufficient_data";

  return {
    summary,
    volume: {
      totalSequences: total,
      completeSequences: complete.length,
      partialSequences: total - complete.length,
      matches,
      sequencesPerMatch: average(total, matches),
      avgEventsPerSequence: average(events, total),
      avgPassesPerSequence: average(passes, total),
    },
    buildUp: groupProfile(
      sequences.filter((s) => buildUpSet.has(s.sequence_type)),
      total,
    ),
    progression: {
      middleThirdProgression: measure(middleProgression, measurableProgressionStart, total),
      finalThirdEntries: measure(finalThirdEntries, measurableFinalThird, total),
      boxEntries: measure(boxEntries, measurableBox, total),
      progressiveSequences: measure(progressiveSequences, total),
      finalThirdChannels,
      boxEntryChannels,
    },
    attack: {
      directAttacks: sequences.filter((s) => DIRECT_TYPES.includes(s.sequence_type)).length,
      transitionAttacks: sequences.filter((s) => transitionSet.has(s.sequence_type)).length,
      restartAttacks: sequences.filter((s) => RESTART_TYPES.includes(s.sequence_type)).length,
      sequenceToShotRate: measure(withShot, total),
      sequenceToGoalRate: measure(withGoal, total),
    },
    outcomes,
    outcomeGroups: {
      retainedOrStopped: outcomes.retained + outcomes.stopped,
      turnovers: outcomes.turnover,
      offsides: outcomes.offside,
      fouls: outcomes.foul,
      shotsAny: outcomes.shot + outcomes.shot_on_target + outcomes.goal,
      goals: outcomes.goal,
    },
    byStartReason,
    byEndReason,
    byType,
    spatial: {
      startPoints,
      endPoints,
      lossPoints,
      buildUpPaths,
      transitionStartPoints,
      sequencesMissingSpatialData: missingSpatial,
      spatialCoverage: measure(total - missingSpatial, total),
    },
    distributions: {
      passesPerSequence: [
        { key: "0", label: "No pass tagged", count: passBuckets.b0 },
        { key: "1-2", label: "1–2 passes", count: passBuckets.b1_2 },
        { key: "3-4", label: "3–4 passes", count: passBuckets.b3_4 },
        { key: "5-6", label: "5–6 passes", count: passBuckets.b5_6 },
        { key: "7+", label: "7+ passes", count: passBuckets.b7 },
      ],
      actionsToFinalThird: [
        { key: "1-3", label: "1–3 actions", count: ftaBuckets.b1_3 },
        { key: "4-6", label: "4–6 actions", count: ftaBuckets.b4_6 },
        { key: "7+", label: "7+ actions", count: ftaBuckets.b7 },
        { key: "none", label: "Never reached", count: ftaBuckets.notReached },
      ],
      sequencesReachingFinalThird: measure(finalThirdEntries, measurableFinalThird, total),
      avgProgressionDistance: average(progressionTotal, progressionMeasurable, total),
      avgVerticality: average(verticalityTotal, verticalityMeasurable, total),
    },
    finalThirdQuality: buildFinalThirdQuality(ftQuality),
    players: {
      starters: playerCounts(complete, (s) => s.players_involved[0] ?? null, playerLimit),
      finishers: playerCounts(
        complete,
        (s) => s.players_involved[s.players_involved.length - 1] ?? null,
        playerLimit,
      ),
      involvement: [...involvement.values()].sort((a, b) => b.sequences - a.sequences),
    },
    trends: {
      perMatch: perMatchRows,
      recent:
        matches > recentWindow
          ? slice("recent", `Last ${Math.min(recentWindow, matches)} matches`, recentSequences, recentIds.size)
          : null,
      season: slice("season", "All matches", sequences, matches),
      byVenue: groupBy(
        sequences,
        contexts,
        (c) => c.venue,
        (k) => (k === "unknown" ? "Venue not recorded" : k[0]!.toUpperCase() + k.slice(1)),
      ),
      byCompetition: groupBy(
        sequences,
        contexts,
        (c) => c.competition ?? "unknown",
        (k) => (k === "unknown" ? "Competition not recorded" : k),
      ),
    },
    timing: {
      sequencesWithReliableTiming: reliableTiming,
      coverage: timingCoverage,
      tempo: timingState,
      duration: timingState,
      fastAttack: timingState,
      timeToShot: timingState,
      note:
        timingState === "insufficient_data"
          ? "Tempo, duration, fast attack and time-to-shot are unavailable: tagged timestamps are not precise enough."
          : "Timing metrics are estimates only — treat them as indicative, not conclusive.",
    },
    videoReviewable: measure(videoReviewable, total),
  };
}
