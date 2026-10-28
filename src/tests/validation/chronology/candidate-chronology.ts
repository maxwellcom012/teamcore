// Stage B — Candidate chronology engine (EXPERIMENTAL, NOT AUTHORITATIVE).
//
// Isolated validation module: never imported by application code. It produces
// one explicit, auditable ordering artifact per match period under a
// conservative time-basis contract:
//
//   1. video  — only when EVERY event in the period has a valid
//               video_start_ms AND a video_source_id, AND an explicit
//               metadata flag certifies all sources share one aligned base.
//   2. clock  — only when EVERY event has a valid clock_ms AND an explicit
//               metadata flag certifies one known clock basis.
//   3. coarse — only when EVERY event has a valid minute AND second.
//   4. unresolved — no order is claimed; events go to the unresolved ledger.
//
// Forbidden as chronology evidence: tagged_at, created_at, upload order,
// player identity, event type, UUID. A stable identifier is used ONLY for
// reproducible serialization inside tie groups — never to turn a material
// chronology tie into a claim of known order.
//
// Nothing is interpolated, merged, reclassified, attached to incidents, or
// silently dropped: every input event is accounted for exactly once.

import { createHash } from "node:crypto";
import { PERIOD_ORDER } from "@/lib/sequences/sequence-ordering";

export interface CandidateEventInput {
  id: string;
  match_id: string;
  period: string;
  minute?: number | null;
  second?: number | null;
  clock_ms?: number | null;
  video_start_ms?: number | null;
  video_source_id?: string | null;
}

export interface ChronologyMetadata {
  /** Explicit external certification: every video_source_id in scope shares one aligned time base. Never inferred. */
  videoSourcesAligned: boolean;
  /** Explicit external certification: all clock_ms values share one known basis. Never inferred. */
  clockBasisKnown: boolean;
}

export type TimeBasis = "video" | "clock" | "coarse" | "unresolved";

export interface UnresolvedTie {
  /** IDs sorted for reproducible serialization only — this is NOT an order claim. */
  eventIds: string[];
  reason: string;
}

export interface InvalidTiming {
  eventId: string;
  field: string;
  reason: string;
}

/** Contract version. v2 (Stage C) replaced the flat `orderedEventIds` with `orderGroups`. */
export const CHRONOLOGY_CONTRACT_VERSION = 2 as const;

/**
 * One position in the proven partial order (a weak order). Groups are ordered
 * by `index`; members of a multi-member group have NO relative order.
 */
export interface OrderGroup {
  /** Proven position of this group within the period. */
  index: number;
  /** ID-sorted for deterministic SERIALIZATION ONLY — never a chronology claim. */
  eventIds: string[];
  /** True only for singletons; a multi-member group claims no internal order. */
  orderClaim: boolean;
  /**
   * Conservative: true for every multi-member group. The chronology layer has no
   * event-type evidence, so no tie is ever assumed decision-irrelevant.
   */
  material: boolean;
}

export interface CandidateChronologyArtifact {
  /** Always true: this artifact is experimental and not authoritative. */
  experimental: true;
  /** Always false: no consumer may treat this as an official ordering. */
  authoritative: false;
  contractVersion: typeof CHRONOLOGY_CONTRACT_VERSION;
  matchId: string;
  period: string;
  /** Deterministic fingerprint of the normalized, id-sorted input + metadata. */
  inputFingerprint: string;
  basis: TimeBasis;
  basisReason: string;
  /** Proven partial order: singletons and tie groups, in index order. */
  orderGroups: OrderGroup[];
  /** Tie ledger (reasons) for every multi-member group, same membership as orderGroups. */
  unresolvedTies: UnresolvedTie[];
  /** Annotation ledger: invalid timing fields observed (not an exclusive accounting category). */
  invalidTiming: InvalidTiming[];
  /** Extra rows whose id was already present (first occurrence kept). */
  duplicateIds: string[];
  /** Events that could not be placed at all (unresolved basis or unknown period). */
  unresolvedEvents: string[];
  completeness: { inputCount: number; accountedCount: number; complete: boolean };
  status: "complete" | "complete_with_unresolved" | "unresolved";
}

const validMs = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
const validMinute = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
const validSecond = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 60;

/** Canonical normalization: only chronology-relevant fields, id-sorted. */
function normalize(events: readonly CandidateEventInput[]) {
  return events
    .map((e) => ({
      id: e.id,
      match_id: e.match_id,
      period: e.period,
      minute: e.minute ?? null,
      second: e.second ?? null,
      clock_ms: e.clock_ms ?? null,
      video_start_ms: e.video_start_ms ?? null,
      video_source_id: e.video_source_id ?? null,
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function inputFingerprint(
  events: readonly CandidateEventInput[],
  metadata: ChronologyMetadata,
): string {
  const canonical = JSON.stringify({ events: normalize(events), metadata });
  return createHash("sha256").update(canonical).digest("hex");
}

function collectInvalidTiming(events: readonly CandidateEventInput[]): InvalidTiming[] {
  const out: InvalidTiming[] = [];
  for (const e of events) {
    if (e.video_start_ms != null && !validMs(e.video_start_ms))
      out.push({ eventId: e.id, field: "video_start_ms", reason: "missing, non-finite or negative" });
    if (e.clock_ms != null && !validMs(e.clock_ms))
      out.push({ eventId: e.id, field: "clock_ms", reason: "missing, non-finite or negative" });
    if (e.minute != null && !validMinute(e.minute))
      out.push({ eventId: e.id, field: "minute", reason: "non-finite or negative" });
    if (e.second != null && !validSecond(e.second))
      out.push({ eventId: e.id, field: "second", reason: "non-finite or outside 0–59" });
  }
  return out;
}

interface BasisSelection {
  basis: TimeBasis;
  reason: string;
  key: ((e: CandidateEventInput) => number) | null;
}

function selectBasis(
  events: readonly CandidateEventInput[],
  metadata: ChronologyMetadata,
): BasisSelection {
  if (
    events.every((e) => validMs(e.video_start_ms) && !!e.video_source_id) &&
    metadata.videoSourcesAligned
  ) {
    return {
      basis: "video",
      reason: "All events carry valid video timing on certified aligned sources",
      key: (e) => e.video_start_ms as number,
    };
  }
  if (events.every((e) => validMs(e.clock_ms)) && metadata.clockBasisKnown) {
    return {
      basis: "clock",
      reason: "Video timing unusable; all events carry valid clock_ms on a certified known basis",
      key: (e) => e.clock_ms as number,
    };
  }
  if (events.every((e) => validMinute(e.minute) && validSecond(e.second))) {
    return {
      basis: "coarse",
      reason: "Video/clock unusable; all events carry valid minute and second",
      key: (e) => (e.minute as number) * 60 + (e.second as number),
    };
  }
  return {
    basis: "unresolved",
    reason: "No time basis satisfies the validity and compatibility requirements; no order claimed",
    key: null,
  };
}

/**
 * Build the candidate chronology artifact for ONE match period.
 * Input may arrive in any order; the artifact is permutation-invariant.
 */
export function buildPeriodChronology(
  matchId: string,
  period: string,
  events: readonly CandidateEventInput[],
  metadata: ChronologyMetadata,
): CandidateChronologyArtifact {
  const fingerprint = inputFingerprint(events, metadata);

  // Deterministic entry: sort by id (serialization only, not chronology).
  const sorted = normalize(events) as CandidateEventInput[];

  // Duplicate IDs: first occurrence kept, extras recorded explicitly.
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  const unique: CandidateEventInput[] = [];
  for (const e of sorted) {
    if (seen.has(e.id)) duplicateIds.push(e.id);
    else {
      seen.add(e.id);
      unique.push(e);
    }
  }

  const invalidTiming = collectInvalidTiming(unique);
  const selection = selectBasis(unique, metadata);

  const orderGroups: OrderGroup[] = [];
  const unresolvedTies: UnresolvedTie[] = [];
  const unresolvedEvents: string[] = [];

  if (selection.key) {
    const byKey = new Map<number, CandidateEventInput[]>();
    for (const e of unique) {
      const k = selection.key(e);
      const list = byKey.get(k);
      if (list) list.push(e);
      else byKey.set(k, [e]);
    }
    for (const k of [...byKey.keys()].sort((a, b) => a - b)) {
      const group = byKey.get(k)!;
      // IDs sorted for reproducible serialization ONLY — no order is claimed.
      const ids = group.map((e) => e.id).sort();
      const isTie = ids.length > 1;
      orderGroups.push({ index: orderGroups.length, eventIds: ids, orderClaim: !isTie, material: isTie });
      if (isTie) {
        unresolvedTies.push({
          eventIds: ids,
          reason: `Equal ${selection.basis} timestamps (${k}); chronology tie not resolved`,
        });
      }
    }
  } else {
    unresolvedEvents.push(...unique.map((e) => e.id).sort());
  }

  const accounted =
    orderGroups.reduce((n, g) => n + g.eventIds.length, 0) + unresolvedEvents.length;
  const completeness = {
    inputCount: events.length,
    accountedCount: accounted + duplicateIds.length,
    complete: accounted === unique.length && accounted + duplicateIds.length === events.length,
  };

  const status: CandidateChronologyArtifact["status"] =
    selection.basis === "unresolved"
      ? "unresolved"
      : unresolvedTies.length > 0
        ? "complete_with_unresolved"
        : "complete";

  return {
    experimental: true,
    authoritative: false,
    contractVersion: CHRONOLOGY_CONTRACT_VERSION,
    matchId,
    period,
    inputFingerprint: fingerprint,
    basis: selection.basis,
    basisReason: selection.reason,
    orderGroups,
    unresolvedTies,
    invalidTiming,
    duplicateIds,
    unresolvedEvents,
    completeness,
    status,
  };
}

/**
 * Build one artifact per period for a match. Events with an unknown period
 * are not ordered; they appear in a dedicated unresolved artifact.
 */
export function buildMatchChronology(
  matchId: string,
  events: readonly CandidateEventInput[],
  metadata: ChronologyMetadata,
): CandidateChronologyArtifact[] {
  const byPeriod = new Map<string, CandidateEventInput[]>();
  const unknownPeriod: CandidateEventInput[] = [];
  for (const e of events) {
    if ((PERIOD_ORDER as readonly string[]).includes(e.period)) {
      const list = byPeriod.get(e.period);
      if (list) list.push(e);
      else byPeriod.set(e.period, [e]);
    } else {
      unknownPeriod.push(e);
    }
  }
  const artifacts: CandidateChronologyArtifact[] = [];
  for (const period of PERIOD_ORDER) {
    const list = byPeriod.get(period);
    if (list && list.length > 0) {
      artifacts.push(buildPeriodChronology(matchId, period, list, metadata));
    }
  }
  if (unknownPeriod.length > 0) {
    const artifact = buildPeriodChronology(matchId, "unknown", unknownPeriod, {
      videoSourcesAligned: false,
      clockBasisKnown: false,
    });
    // Unknown period: never claim an order, even when timing fields look valid.
    artifact.basis = "unresolved";
    artifact.basisReason = "Period is unknown or outside the recognized period set; no order claimed";
    artifact.unresolvedEvents = [
      ...artifact.orderGroups.flatMap((g) => g.eventIds),
      ...artifact.unresolvedEvents,
    ].sort();
    artifact.orderGroups = [];
    artifact.unresolvedTies = [];
    artifact.status = "unresolved";
    artifacts.push(artifact);
  }
  return artifacts;
}
