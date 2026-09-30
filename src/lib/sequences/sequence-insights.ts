// Sequence Insights — coach-facing roll-ups over Sequence Engine output.
//
// Pure and deterministic. Consumes `MatchSequence` exactly as the engine
// produced it: no classification, outcome, orientation or channel rule is
// redefined here. Every rate is a `measure()` with its measurable denominator,
// so missing coordinates stay missing instead of counting as "did not happen".

import type { PitchThird } from "@/lib/pitch-orientation";
import { measure, type Measure } from "./sequence-aggregate";
import type {
  MatchSequence,
  PitchChannel,
  SequenceInputEvent,
  SequenceOutcome,
  SequenceType,
} from "./sequence-types";
import { REGAIN_START_TYPES, RESTART_START_TYPES } from "./sequence-semantics";

// -- Type groups (the coach's five attack types + unclassified) -------------

export type SequenceTypeGroup =
  | "build_up"
  | "midfield_progression"
  | "final_third_attack"
  | "direct_attack"
  | "transition"
  | "other"
  | "unclassified";

export const TYPE_GROUP_ORDER: readonly SequenceTypeGroup[] = [
  "build_up",
  "midfield_progression",
  "final_third_attack",
  "direct_attack",
  "transition",
  "other",
  "unclassified",
];

export const TYPE_GROUP_LABEL: Record<SequenceTypeGroup, string> = {
  build_up: "Build-up",
  midfield_progression: "Midfield progression",
  final_third_attack: "Final-third attack",
  direct_attack: "Direct attack",
  transition: "Transition",
  other: "Restart / long possession",
  unclassified: "Unclassified",
};

export function sequenceTypeGroup(t: SequenceType): SequenceTypeGroup {
  switch (t) {
    case "build_up":
    case "gk_build_up":
      return "build_up";
    case "midfield_progression":
      return "midfield_progression";
    case "final_third_attack":
      return "final_third_attack";
    case "direct_attack":
      return "direct_attack";
    case "transition_to_attack":
    case "regain_to_attack":
      return "transition";
    case "unclassified":
      return "unclassified";
    default:
      return "other";
  }
}

// -- 1. Effectiveness by type ----------------------------------------------

export interface EffectivenessRow {
  group: SequenceTypeGroup;
  total: number;
  finalThirdEntries: number;
  boxEntries: number;
  /** Sequences containing at least one shot. */
  withShot: number;
  withShotOnTarget: number;
  withGoal: number;
  finalThirdRate: Measure;
  boxRate: Measure;
  shotRate: Measure;
  goalRate: Measure;
}

export function sequenceEffectiveness(seqs: readonly MatchSequence[]): EffectivenessRow[] {
  const by = new Map<SequenceTypeGroup, MatchSequence[]>();
  for (const s of seqs) {
    const g = sequenceTypeGroup(s.sequence_type);
    const list = by.get(g);
    if (list) list.push(s);
    else by.set(g, [s]);
  }
  return TYPE_GROUP_ORDER.filter((g) => by.has(g)).map((group) => {
    const list = by.get(group)!;
    const ftMeasurable = list.filter((s) => s.metrics.finalThirdEntry !== null).length;
    const boxMeasurable = list.filter((s) => s.metrics.boxEntry !== null).length;
    const ft = list.filter((s) => s.metrics.finalThirdEntry === true).length;
    const box = list.filter((s) => s.metrics.boxEntry === true).length;
    const shot = list.filter((s) => s.metrics.shots > 0).length;
    const sot = list.filter((s) => s.metrics.shotsOnTarget > 0).length;
    const goal = list.filter((s) => s.metrics.goals > 0).length;
    return {
      group,
      total: list.length,
      finalThirdEntries: ft,
      boxEntries: box,
      withShot: shot,
      withShotOnTarget: sot,
      withGoal: goal,
      finalThirdRate: measure(ft, ftMeasurable, list.length),
      boxRate: measure(box, boxMeasurable, list.length),
      shotRate: measure(shot, list.length),
      goalRate: measure(goal, list.length),
    };
  });
}

// -- 2. Where attacks break down -------------------------------------------

export type EndBucket =
  | "defensive"
  | "middle"
  | "attacking"
  | "penalty_area"
  | "shot"
  | "goal"
  | "negative"
  /** Tagging/data stopped — never presented as a tactical outcome. */
  | "data_ends"
  | "unknown";

export const END_BUCKET_ORDER: readonly EndBucket[] = [
  "negative",
  "defensive",
  "middle",
  "attacking",
  "penalty_area",
  "shot",
  "goal",
  "data_ends",
  "unknown",
];

export const END_BUCKET_LABEL: Record<EndBucket, string> = {
  negative: "Turnover / negative",
  defensive: "Stopped in defensive third",
  middle: "Stopped in middle third",
  attacking: "Stopped in final third",
  penalty_area: "Reached box, no shot",
  shot: "Shot",
  goal: "Goal",
  data_ends: "Tagging ended",
  unknown: "End location missing",
};

const NEGATIVE_OUTCOMES = new Set<SequenceOutcome>([
  "turnover",
  "unsuccessful_final_action",
  "offside",
  "foul",
]);

/** Whether the sequence stopped because tagging/data stopped, not play. */
export function endedByMissingData(s: MatchSequence): boolean {
  return s.end_reason === "possession_gap";
}

export function sequenceEndBucket(s: MatchSequence): EndBucket {
  if (s.metrics.goals > 0) return "goal";
  if (s.metrics.shots > 0) return "shot";
  if (NEGATIVE_OUTCOMES.has(s.outcome)) return "negative";
  if (endedByMissingData(s)) return "data_ends";
  if (s.outcome === "box_entry") return "penalty_area";
  const t = s.metrics.endThird;
  return t ?? "unknown";
}

export type BreakdownDimension = "type" | "start" | "how";

export const BREAKDOWN_DIMENSION_LABEL: Record<BreakdownDimension, string> = {
  type: "Sequence type",
  start: "Start location",
  how: "How it started",
};

const REGAIN = new Set<string>([...REGAIN_START_TYPES, "tackle_won"]);
const RESTART = new Set<string>(RESTART_START_TYPES);

export function howStarted(s: MatchSequence): "restart" | "regain" | "unknown" {
  if (RESTART.has(s.start_reason)) return "restart";
  if (REGAIN.has(s.start_reason)) return "regain";
  return "unknown";
}

const START_LABEL: Record<PitchThird | "unknown", string> = {
  defensive: "GK / defensive third",
  middle: "Middle third",
  attacking: "Final third",
  unknown: "Start location missing",
};
const HOW_LABEL = { restart: "Restart", regain: "Regain", unknown: "Start not tagged" };

export interface BreakdownRow {
  key: string;
  label: string;
  total: number;
  counts: Record<EndBucket, number>;
}

function emptyCounts(): Record<EndBucket, number> {
  return Object.fromEntries(END_BUCKET_ORDER.map((b) => [b, 0])) as Record<EndBucket, number>;
}

export function sequenceBreakdown(
  seqs: readonly MatchSequence[],
  dimension: BreakdownDimension,
): BreakdownRow[] {
  const rows = new Map<string, BreakdownRow>();
  const order: string[] = [];
  const keyOf = (s: MatchSequence): [string, string] => {
    if (dimension === "type") {
      const g = sequenceTypeGroup(s.sequence_type);
      return [g, TYPE_GROUP_LABEL[g]];
    }
    if (dimension === "start") {
      const t = s.metrics.startThird ?? "unknown";
      return [t, START_LABEL[t]];
    }
    const h = howStarted(s);
    return [h, HOW_LABEL[h]];
  };
  const canonical =
    dimension === "type"
      ? [...TYPE_GROUP_ORDER]
      : dimension === "start"
        ? ["defensive", "middle", "attacking", "unknown"]
        : ["restart", "regain", "unknown"];
  for (const s of seqs) {
    const [key, label] = keyOf(s);
    let row = rows.get(key);
    if (!row) {
      row = { key, label, total: 0, counts: emptyCounts() };
      rows.set(key, row);
      order.push(key);
    }
    row.total++;
    row.counts[sequenceEndBucket(s)]++;
  }
  return canonical.filter((k) => rows.has(k)).map((k) => rows.get(k)!);
}

// -- 3. Start → final third → box → shot → goal funnel ----------------------

export interface FunnelRow {
  start: PitchThird;
  total: number;
  finalThird: Measure;
  box: Measure;
  shot: Measure;
  goal: Measure;
}

export function startFunnel(seqs: readonly MatchSequence[]): FunnelRow[] {
  const thirds: PitchThird[] = ["defensive", "middle", "attacking"];
  return thirds.map((start) => {
    const list = seqs.filter((s) => s.metrics.startThird === start);
    const ftM = list.filter((s) => s.metrics.finalThirdEntry !== null);
    const boxM = list.filter((s) => s.metrics.boxEntry !== null);
    return {
      start,
      total: list.length,
      finalThird: measure(
        ftM.filter((s) => s.metrics.finalThirdEntry).length,
        ftM.length,
        list.length,
      ),
      box: measure(boxM.filter((s) => s.metrics.boxEntry).length, boxM.length, list.length),
      shot: measure(list.filter((s) => s.metrics.shots > 0).length, list.length),
      goal: measure(list.filter((s) => s.metrics.goals > 0).length, list.length),
    };
  });
}

// -- 4. Entry channels -----------------------------------------------------

export interface ChannelSplit {
  left: number;
  central: number;
  right: number;
  /** Entries whose channel could not be measured (missing coordinates). */
  unknown: number;
  measurable: number;
}

function split(
  seqs: readonly MatchSequence[],
  entered: (s: MatchSequence) => boolean,
  channel: (s: MatchSequence) => PitchChannel | null,
): ChannelSplit {
  const out: ChannelSplit = { left: 0, central: 0, right: 0, unknown: 0, measurable: 0 };
  for (const s of seqs) {
    if (!entered(s)) continue;
    const c = channel(s);
    if (c) {
      out[c]++;
      out.measurable++;
    } else out.unknown++;
  }
  return out;
}

export function entryChannels(seqs: readonly MatchSequence[]): {
  finalThird: ChannelSplit;
  box: ChannelSplit;
} {
  return {
    finalThird: split(
      seqs,
      (s) => s.metrics.finalThirdEntry === true,
      (s) => s.metrics.finalThirdChannel,
    ),
    box: split(
      seqs,
      (s) => s.metrics.boxEntry === true,
      (s) => s.metrics.entryChannel,
    ),
  };
}

// -- 7. Honesty labels -----------------------------------------------------

export type UnclassifiedReason =
  | "insufficient_events"
  | "missing_coordinates"
  | "incomplete_sequence"
  | "ambiguous_classification";

export const UNCLASSIFIED_REASON_LABEL: Record<UnclassifiedReason, string> = {
  insufficient_events: "Insufficient event data",
  missing_coordinates: "Missing coordinates",
  incomplete_sequence: "Incomplete sequence",
  ambiguous_classification: "Ambiguous classification",
};

/** Why the engine left a sequence unclassified — null when it is classified. */
export function unclassifiedReason(s: MatchSequence): UnclassifiedReason | null {
  if (s.sequence_type !== "unclassified") return null;
  if (s.event_count < 2) return "insufficient_events";
  if (s.metrics.missingSpatialData || !s.metrics.startPoint) return "missing_coordinates";
  if (!s.startKnown || endedByMissingData(s)) return "incomplete_sequence";
  return "ambiguous_classification";
}

export type PartialEnding = "data_ends" | "genuine_stop" | "tactical";

/**
 * Separates "the sequence stopped because tagging/data stopped" from a real
 * retained/stopped possession, so incomplete data is never read as tactics.
 */
export function sequenceEnding(s: MatchSequence): PartialEnding {
  if (endedByMissingData(s)) return "data_ends";
  if (s.outcome === "retained" || s.outcome === "stopped") return "genuine_stop";
  return "tactical";
}

// -- 5. Full sequence video window -----------------------------------------

export const FULL_SEQUENCE_PRE_ROLL_MS = 3000;
export const FULL_SEQUENCE_POST_ROLL_MS = 2000;

export type FullSequenceClip =
  | { status: "ready"; startMs: number; endMs: number; sourceKey: string; timedEvents: number }
  | { status: "no-timing" | "mixed-sources" };

const validMs = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

/**
 * The stored window covering every timed event in the sequence (unpadded —
 * padding and clamping to the media length are applied by the clip resolver).
 * Never interpolates: events without timing are ignored, and a sequence split
 * across two different video files is refused rather than stitched.
 */
export function fullSequenceClipWindow(
  events: readonly Pick<
    SequenceInputEvent,
    "video_start_ms" | "video_end_ms" | "video_source_id" | "period"
  >[],
): FullSequenceClip {
  const timed = events.filter((e) => validMs(e.video_start_ms));
  if (timed.length === 0) return { status: "no-timing" };
  const keys = new Set(timed.map((e) => e.video_source_id ?? `period:${e.period ?? ""}`));
  if (keys.size > 1) return { status: "mixed-sources" };
  const startMs = Math.min(...timed.map((e) => e.video_start_ms as number));
  const endMs = Math.max(
    ...timed.map((e) =>
      validMs(e.video_end_ms) && (e.video_end_ms as number) > (e.video_start_ms as number)
        ? (e.video_end_ms as number)
        : (e.video_start_ms as number),
    ),
  );
  return { status: "ready", startMs, endMs, sourceKey: [...keys][0]!, timedEvents: timed.length };
}
