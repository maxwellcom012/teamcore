// Stage E — Full football-rule compatibility (EXPERIMENTAL, NOT AUTHORITATIVE).
//
// Isolated validation module: never imported by application code, never run
// on real or frozen match data. It evaluates the UNCHANGED legacy football
// rules (sequence reconstruction → Team Transitions → defensive possession
// loss → next-sequence/quick regain) over every admissible total order of a
// Stage C partial order (contract v2 orderGroups).
//
// Why the legacy functions are reused instead of re-implemented:
//   the Stage D audit found the real rules carry far more state than the
//   Stage C model (open sequence, save/claim follow-up, unbounded follow-up
//   scan, positional ≤5-event window). Re-implementing them would be a
//   simplified substitute. Instead each admissible order is "pinned" so the
//   legacy sorters reproduce it exactly, and the legacy pipeline is run as is.
//
// Pinning (adaptation, legacy code untouched):
//   - The legacy sequence sorter falls back to `tagged_at` only after period,
//     video/clock (both absent here), minute and second compare equal. Each
//     copy receives a synthetic `tagged_at` equal to its rank in the admissible
//     order, and `created_at` is cleared.
//   - Team Transitions sorts by period/minute/second with a STABLE sort, so
//     ties keep input order; the copies are passed in the admissible order.
//   - `tagged_at`/`created_at` are read by no other legacy rule (verified by
//     source search, documented in the Stage E report). Every pinned run
//     asserts the legacy sorter reproduced the intended order; a mismatch
//     throws instead of producing a number.
//   - Pinning is only valid for coarse (minute/second) input. Events carrying
//     video_start_ms or clock_ms are refused, because the legacy sorter would
//     then order them by a basis the candidate has not certified.
//
// Anchors: NONE are claimed. Every legacy rule here can look across an
// arbitrary number of events (open sequence, follow-up scan to the end of the
// period, per-match sequence index), so state equivalence at a boundary has
// not been demonstrated. The whole match is one segment, enumerated jointly
// under the Stage C caps. Above the cap, nothing numeric is reported.

import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { orderSequenceEvents } from "@/lib/sequences/sequence-ordering";
import type { SequenceInputEvent } from "@/lib/sequences/sequence-types";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import { analyseDefensivePossessionLoss } from "@/lib/team-defending";
import { analysePossessionLoss } from "@/lib/team-possession-loss/analysis";
import { resolveRecoveries } from "@/lib/matches/action-taxonomy";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import {
  buildMatchChronology,
  type CandidateChronologyArtifact,
  type CandidateEventInput,
} from "./candidate-chronology";
import { TieGroup, factorial } from "./tie-group";
import { DEFAULT_OPTIONS } from "./partial-order-analysis";

export const STAGE_E_EVALUATOR_VERSION = 1 as const;

/** Synthetic event shape: the legacy rule inputs plus candidate chronology fields. */
export interface SyntheticEvent extends CandidateEventInput {
  event_type: string;
  outcome?: string | null;
  side?: string | null;
  player_id?: string | null;
  related_player_id?: string | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  parent_event_id?: string | null;
}

// ---------------------------------------------------------------------------
// D. Data-integrity contract (match-wide identity)
// ---------------------------------------------------------------------------

export interface IntegrityReport {
  inputRows: number;
  uniqueEvents: number;
  /** Extra rows whose id AND full content equal an earlier row. */
  exactDuplicateRows: { eventId: string; rows: number }[];
  /** Ids carried by rows with differing content — no winner is selected. */
  conflicts: { eventId: string; rows: number; reason: string }[];
  /** Rows excluded from analysis, each with a reason. Never silent. */
  excluded: { eventId: string; rows: number; reason: string }[];
  accounting: { kept: number; duplicates: number; conflicting: number; complete: boolean };
}

/**
 * Content identity: every field present on the row, keys sorted, undefined ≡
 * null. Two rows are the SAME record only if the id and this content match.
 * Equal timestamps, types, players or coordinates under different ids never
 * merge — id is the only identity key the schema provides.
 */
function contentKey(e: SyntheticEvent): string {
  const o = e as unknown as Record<string, unknown>;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined && o[k] !== null).sort();
  return JSON.stringify(keys.map((k) => [k, o[k]]));
}

export function checkIntegrity(rows: readonly SyntheticEvent[]): {
  report: IntegrityReport;
  unique: SyntheticEvent[];
} {
  const byId = new Map<string, SyntheticEvent[]>();
  for (const r of rows) {
    const list = byId.get(r.id);
    if (list) list.push(r);
    else byId.set(r.id, [r]);
  }
  const unique: SyntheticEvent[] = [];
  const exactDuplicateRows: IntegrityReport["exactDuplicateRows"] = [];
  const conflicts: IntegrityReport["conflicts"] = [];
  const excluded: IntegrityReport["excluded"] = [];
  let duplicates = 0;
  let conflicting = 0;
  for (const id of [...byId.keys()].sort()) {
    const list = byId.get(id)!;
    const keys = new Set(list.map(contentKey));
    if (keys.size > 1) {
      conflicts.push({ eventId: id, rows: list.length, reason: "same id, differing content" });
      excluded.push({ eventId: id, rows: list.length, reason: "integrity_conflict" });
      conflicting += list.length;
      continue;
    }
    unique.push(list[0]!);
    if (list.length > 1) {
      exactDuplicateRows.push({ eventId: id, rows: list.length - 1 });
      excluded.push({ eventId: id, rows: list.length - 1, reason: "exact_duplicate" });
      duplicates += list.length - 1;
    }
  }
  return {
    unique,
    report: {
      inputRows: rows.length,
      uniqueEvents: unique.length,
      exactDuplicateRows,
      conflicts,
      excluded,
      accounting: {
        kept: unique.length,
        duplicates,
        conflicting,
        complete: unique.length + duplicates + conflicting === rows.length,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// A. Period-scoped pairing (candidate rule; legacy functions unchanged)
// ---------------------------------------------------------------------------

const periodKey = (e: { match_id?: string | null; period?: string | null }) =>
  `${e.match_id ?? "?"}|${e.period ?? "unknown"}`;

function byPeriod<T extends { match_id?: string | null; period?: string | null }>(rows: readonly T[]) {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = periodKey(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return m;
}

/** Legacy ±5 s recovery de-duplication, applied separately inside each period. */
export function periodScopedRecoveries(rows: readonly SyntheticEvent[]): SyntheticEvent[] {
  return [...byPeriod(rows).values()].flatMap((list) => resolveRecoveries(list as never) as SyntheticEvent[]);
}

/** Legacy ±10 s one-to-one shot–goal pairing, applied separately inside each period. */
export function periodScopedShotAttempts(rows: readonly SyntheticEvent[]): SyntheticEvent[] {
  return [...byPeriod(rows).values()].flatMap((list) => resolveShotAttempts(list as never) as SyntheticEvent[]);
}

// ---------------------------------------------------------------------------
// Pinned legacy run
// ---------------------------------------------------------------------------

export interface LegacyOutputs {
  sequences: { ids: string[]; start: string; end: string; startReason: string; endReason: string }[];
  defensiveRows: {
    endEventId: string;
    lossReason: string;
    lossPlayerId: string | null;
    defensiveActions: number;
    recovered: boolean;
    concededLinked: boolean;
    outcome: string;
  }[];
  lost: number;
  recovered: number;
  conceded: number;
  attackingTransitions: number;
  nextSequenceRegains: number;
  quickRegains: number;
}

const PIN_BASE = Date.UTC(2000, 0, 1);

/** Run the UNCHANGED legacy pipeline on one match whose order is fully given. */
export function runLegacyPinned(matchId: string, ordered: readonly SyntheticEvent[]): LegacyOutputs {
  const pinned = ordered.map((e, i) => ({
    ...e,
    tagged_at: new Date(PIN_BASE + i * 1000).toISOString(),
    created_at: null,
  }));
  const got = orderSequenceEvents(pinned as unknown as SequenceInputEvent[]).map((e) => e.id);
  const want = pinned.map((e) => e.id);
  if (got.join("|") !== want.join("|")) throw new Error("pin failed: legacy sorter did not reproduce the order");
  return runLegacy(matchId, pinned);
}

/** Legacy pipeline on rows exactly as given (the legacy sorters decide order). */
export function runLegacy(matchId: string, rows: readonly SyntheticEvent[]): LegacyOutputs {
  const built = buildSequenceDataset({
    matches: [{ id: matchId, status: "completed", attack_direction: null }],
    events: rows,
  });
  const transitions = analyseTeamTransitions(built.sequences, rows as unknown as TransitionEvent[], 1);
  const loss = analyseDefensivePossessionLoss(transitions.defensive.rows);
  const orientation = built.orientationByMatch.get(matchId);
  const pl = analysePossessionLoss({
    sequences: built.sequences,
    eventsByMatch: new Map([[matchId, rows as unknown as SequenceInputEvent[]]]),
    orientationByMatch: new Map(orientation ? [[matchId, orientation.config]] : []),
  });
  const endById = new Map(built.sequences.map((s) => [s.sequence_id, s.end_event_id]));
  return {
    sequences: built.sequences.map((s) => ({
      ids: [...s.event_ids],
      start: s.start_event_id,
      end: s.end_event_id,
      startReason: s.start_reason,
      endReason: s.end_reason,
    })),
    defensiveRows: transitions.defensive.rows.map((r) => ({
      endEventId: endById.get(r.sequenceId) ?? "?",
      lossReason: r.lossReason,
      lossPlayerId: r.lossPlayerId,
      defensiveActions: r.defensiveActions,
      recovered: r.recovered,
      concededLinked: r.concededLinked,
      outcome: r.outcome,
    })),
    lost: loss.total,
    recovered: transitions.defensive.rows.filter((r) => r.recovered).length,
    conceded: transitions.defensive.rows.filter((r) => r.concededLinked).length,
    attackingTransitions: transitions.attacking.rows.length,
    nextSequenceRegains: pl.regains,
    quickRegains: pl.pairs.filter((p) => p.regainWithinWindow).length,
  };
}

// ---------------------------------------------------------------------------
// Partial-order evaluation
// ---------------------------------------------------------------------------

export const SCALAR_METRICS = [
  "lost",
  "recovered",
  "conceded",
  "attackingTransitions",
  "nextSequenceRegains",
  "quickRegains",
] as const;
export type ScalarMetric = (typeof SCALAR_METRICS)[number];

export type StageERange = { kind: "exact"; min: number; max: number } | { kind: "unavailable" };

export interface StageEMetric {
  status: "established" | "unresolved";
  /** Present only when established under every admissible order. */
  value: number | null;
  range: StageERange;
  reason: "order_dependent" | "cap_exceeded" | "unresolved_period" | "integrity_conflict" | "timing_basis_refused" | null;
}

export type StageERefusal = Exclude<StageEMetric["reason"], "order_dependent" | null>;

export interface StageEResult {
  experimental: true;
  authoritative: false;
  evaluatorVersion: typeof STAGE_E_EVALUATOR_VERSION;
  matchId: string;
  integrity: IntegrityReport;
  refused: StageERefusal | null;
  /** Number of admissible total orders evaluated (0 when refused). */
  ordersEvaluated: number;
  metrics: Record<ScalarMetric, StageEMetric>;
  /** Recovered ÷ lost, enumerated jointly per order (never from separate ranges). */
  recoveryRate: StageEMetric;
  /** Per event: sequence membership + end reason identical under every order. */
  eventStatus: Record<string, "established" | "order_dependent" | "not_evaluated">;
  /** Whole sequence list / defensive rows identical under every order. */
  sequencesEstablished: boolean | null;
  defensiveRowsEstablished: boolean | null;
}

const unavailable = (reason: StageEMetric["reason"]): StageEMetric => ({
  status: "unresolved",
  value: null,
  range: { kind: "unavailable" },
  reason,
});

function refuse(
  matchId: string,
  integrity: IntegrityReport,
  reason: StageERefusal,
  ids: readonly string[],
): StageEResult {
  const metrics = Object.fromEntries(SCALAR_METRICS.map((m) => [m, unavailable(reason)])) as Record<
    ScalarMetric,
    StageEMetric
  >;
  return {
    experimental: true,
    authoritative: false,
    evaluatorVersion: STAGE_E_EVALUATOR_VERSION,
    matchId,
    integrity,
    refused: reason,
    ordersEvaluated: 0,
    metrics,
    recoveryRate: unavailable(reason),
    eventStatus: Object.fromEntries(ids.map((id) => [id, "not_evaluated" as const])),
    sequencesEstablished: null,
    defensiveRowsEstablished: null,
  };
}

function summarize(values: readonly number[]): StageEMetric {
  const distinct = new Set(values);
  const min = Math.min(...values);
  const max = Math.max(...values);
  return distinct.size === 1
    ? { status: "established", value: values[0]!, range: { kind: "exact", min, max }, reason: null }
    : { status: "unresolved", value: null, range: { kind: "exact", min, max }, reason: "order_dependent" };
}

export interface EvaluateOptions {
  maxGroupSize: number;
  maxSegmentCombinations: number;
}

export function evaluateMatch(
  matchId: string,
  rows: readonly SyntheticEvent[],
  options: EvaluateOptions = {
    maxGroupSize: DEFAULT_OPTIONS.maxGroupSize,
    maxSegmentCombinations: DEFAULT_OPTIONS.maxSegmentCombinations,
  },
): StageEResult {
  const { report, unique } = checkIntegrity(rows);
  const allIds = [...new Set(rows.map((r) => r.id))].sort();
  if (report.conflicts.length > 0) return refuse(matchId, report, "integrity_conflict", allIds);
  if (unique.some((e) => e.video_start_ms != null || e.clock_ms != null)) {
    return refuse(matchId, report, "timing_basis_refused", allIds);
  }

  const artifacts: CandidateChronologyArtifact[] = buildMatchChronology(matchId, unique, {
    videoSourcesAligned: false,
    clockBasisKnown: false,
  });
  if (artifacts.some((a) => a.status === "unresolved")) {
    return refuse(matchId, report, "unresolved_period", allIds);
  }

  // Caps (Stage C values): checked BEFORE any enumeration.
  const groups = artifacts.flatMap((a) =>
    a.orderGroups.map((g) => new TieGroup(g.index, g.eventIds, g.material)),
  );
  let combos = 1;
  for (const g of groups) {
    if (g.size > options.maxGroupSize) return refuse(matchId, report, "cap_exceeded", allIds);
    combos *= factorial(g.size);
    if (combos > options.maxSegmentCombinations) return refuse(matchId, report, "cap_exceeded", allIds);
  }

  const byId = new Map(unique.map((e) => [e.id, e]));
  const perms = groups.map((g) => [...g.admissibleOrders()]);
  const outputs: LegacyOutputs[] = [];
  const order: string[] = [];
  const walk = (gi: number) => {
    if (gi === perms.length) {
      outputs.push(runLegacyPinned(matchId, order.map((id) => byId.get(id)!)));
      return;
    }
    for (const p of perms[gi]!) {
      order.push(...p);
      walk(gi + 1);
      order.length -= p.length;
    }
  };
  walk(0);

  const metrics = Object.fromEntries(
    SCALAR_METRICS.map((m) => [m, summarize(outputs.map((o) => o[m]))]),
  ) as Record<ScalarMetric, StageEMetric>;

  // Ratio: joint per order; undefined when an order has zero losses.
  const ratios = outputs.map((o) => (o.lost > 0 ? o.recovered / o.lost : null));
  const recoveryRate: StageEMetric = ratios.some((r) => r === null)
    ? unavailable("order_dependent")
    : summarize(ratios as number[]);

  const signature = (o: LegacyOutputs, id: string) => {
    const s = o.sequences.find((q) => q.ids.includes(id));
    return s ? `${[...s.ids].sort().join(",")}|${s.endReason}` : "outside";
  };
  const eventStatus: StageEResult["eventStatus"] = {};
  for (const id of allIds) {
    const sigs = new Set(outputs.map((o) => signature(o, id)));
    eventStatus[id] = sigs.size === 1 ? "established" : "order_dependent";
  }
  const seqSig = (o: LegacyOutputs) =>
    JSON.stringify(o.sequences.map((s) => [[...s.ids].sort(), s.startReason, s.endReason]).sort());
  const defSig = (o: LegacyOutputs) => JSON.stringify([...o.defensiveRows].map((r) => ({ ...r })).sort((a, b) => (a.endEventId < b.endEventId ? -1 : 1)));

  return {
    experimental: true,
    authoritative: false,
    evaluatorVersion: STAGE_E_EVALUATOR_VERSION,
    matchId,
    integrity: report,
    refused: null,
    ordersEvaluated: outputs.length,
    metrics,
    recoveryRate,
    eventStatus,
    sequencesEstablished: new Set(outputs.map(seqSig)).size === 1,
    defensiveRowsEstablished: new Set(outputs.map(defSig)).size === 1,
  };
}

// ---------------------------------------------------------------------------
// B. Timing-certification design helper (synthetic only, never applied)
// ---------------------------------------------------------------------------

/**
 * Alignment-tolerance check for the FUTURE certification design. The tolerance
 * has no default: a caller must supply it, and no value is approved.
 */
export function withinAlignmentTolerance(observedOffsetErrorMs: number, toleranceMs: number): boolean {
  if (!Number.isFinite(toleranceMs) || toleranceMs < 0) throw new Error("tolerance must be explicit and non-negative");
  if (!Number.isFinite(observedOffsetErrorMs)) return false;
  return Math.abs(observedOffsetErrorMs) <= toleranceMs;
}
