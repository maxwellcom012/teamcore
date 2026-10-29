// Stage C — partial-order analysis (EXPERIMENTAL, NOT AUTHORITATIVE, SYNTHETIC ONLY).
//
// A deliberately minimal, test-only possession model used to validate the
// partial-order CONTRACT (invariance, ranges, caps, anchors, accounting). It is
// NOT the legacy sequence engine and NOT a proposed football definition:
//   - possession changes when consecutive evaluated events change team;
//   - loss = our → opponent change, attributed to the opponent event;
//   - recovery = opponent → our change, attributed to our event;
//   - quick recovery = recovery within `quickWindow` events of the loss event;
//   - membership = the event that started the possession the event belongs to.
// Legacy sequence helpers are NOT reused (see the Stage C report: blocked).
//
// Rules enforced here:
//   - conclusions are kept only when identical under every admissible order;
//   - ranges are exact only from complete enumeration / proven decomposition,
//     otherwise unavailable (never sampled, truncated or estimated);
//   - unresolved items are never counted as zero;
//   - no identifier ordering, comparison or sorting (static check).

import { CHRONOLOGY_CONTRACT_VERSION, type CandidateChronologyArtifact } from "./candidate-chronology";
import { openGroups, type TieGroup } from "./tie-group";

export type Team = "us" | "opp";

export interface AnalysisOptions {
  maxGroupSize: number;
  maxSegmentProduct: number;
  quickWindow: number;
}

export const DEFAULT_OPTIONS: AnalysisOptions = {
  maxGroupSize: 6,
  maxSegmentProduct: 5040,
  quickWindow: 3,
};

export type Range =
  | { kind: "exact"; min: number; max: number }
  | { kind: "unavailable"; reason: string };

export type UnresolvedReason = "order_dependent" | "cap_exceeded" | "unresolved_period";

export interface UnresolvedItem {
  ref: string;
  reason: UnresolvedReason;
}

export interface Completeness {
  eventsIn: number;
  eventsAccounted: number;
  eventsEvaluated: number;
  eventsNotEvaluated: number;
  complete: boolean;
}

interface Provenance {
  experimental: true;
  authoritative: false;
  contractVersion: typeof CHRONOLOGY_CONTRACT_VERSION;
  inputFingerprints: string[];
}

export type MetricStatus = "complete" | "partial" | "unresolved";

export interface CountMetric extends Provenance {
  metric: string;
  scope: string;
  status: MetricStatus;
  established: number;
  unresolvedItems: number;
  unresolved: UnresolvedItem[];
  range: Range;
  excluded: { ref: string; reason: string }[];
  completeness: Completeness;
}

export interface RatioMetric extends Provenance {
  metric: string;
  scope: string;
  status: MetricStatus;
  /** Only present when identical under every admissible order. */
  value: number | null;
  numeratorEstablished: number;
  denominatorEstablished: number;
  range: Range;
  completeness: Completeness;
}

export interface SegmentReport {
  firstGroup: number;
  lastGroup: number;
  product: number;
  status: "evaluated" | "cap_exceeded";
  /** Evaluations whose results are retained. */
  evaluations: number;
  /** Evaluations of a growing segment that later overflowed; results discarded. */
  discardedEvaluations: number;
  anchoredEnd: boolean;
}

export type EventStatus =
  | { evaluated: true }
  | { evaluated: false; reason: "cap_exceeded" | "unresolved_period" | "no_team_attribution" };

export interface PeriodAnalysis extends Provenance {
  matchId: string;
  period: string;
  segments: SegmentReport[];
  /** Per event: was it a loss/recovery boundary under all, some, or no orders. */
  boundaries: Record<string, "established" | "unresolved">;
  /** Per event: possession-start event under all orders, or unresolved. */
  membership: Record<string, { status: "established"; start: string } | { status: "unresolved" }>;
  eventStatus: Record<string, EventStatus>;
  losses: CountMetric;
  recoveries: CountMetric;
  quickRecoveries: CountMetric;
  quickRecoveryRate: RatioMetric;
}

interface State {
  team: Team | null;
  since: number | null;
  start: string | null;
}

const stateKey = (s: State) => `${s.team}|${s.since}|${s.start}`;

interface Outcome {
  end: State;
  losses: Set<string>;
  recs: Set<string>;
  quick: Set<string>;
  member: Map<string, string>;
}

function step(s: State, id: string, team: Team, w: number, o: Outcome): State {
  let next: State;
  if (s.team === "us" && team === "opp") {
    o.losses.add(id);
    next = { team, since: 0, start: id };
  } else if (s.team === "opp" && team === "us") {
    o.recs.add(id);
    if (s.since !== null) o.quick.add(id);
    next = { team, since: null, start: id };
  } else if (s.team === null) {
    next = { team, since: null, start: id };
  } else {
    const since = s.since === null ? null : s.since + 1 >= w ? null : s.since + 1;
    next = { team, since, start: s.start };
  }
  o.member.set(id, next.start!);
  return next;
}

function enumerate(
  seg: readonly TieGroup[],
  start: State,
  teams: ReadonlyMap<string, Team>,
  w: number,
): Outcome[] {
  const out: Outcome[] = [];
  const rec = (gi: number, s: State, o: Outcome) => {
    if (gi === seg.length) {
      out.push({ ...o, end: s });
      return;
    }
    for (const order of seg[gi]!.admissibleOrders()) {
      const copy: Outcome = {
        end: s,
        losses: new Set(o.losses),
        recs: new Set(o.recs),
        quick: new Set(o.quick),
        member: new Map(o.member),
      };
      let cur = s;
      for (const id of order) {
        const t = teams.get(id);
        if (t) cur = step(cur, id, t, w, copy);
      }
      rec(gi + 1, cur, copy);
    }
  };
  rec(0, start, { end: start, losses: new Set(), recs: new Set(), quick: new Set(), member: new Map() });
  return out;
}

function product(seg: readonly TieGroup[]): number {
  return seg.reduce((p, g) => p * g.admissibleOrderCount(), 1);
}

interface Acc {
  established: number;
  unresolved: UnresolvedItem[];
  min: number;
  max: number;
}

function foldSets(outcomes: readonly Outcome[], pick: (o: Outcome) => Set<string>, acc: Acc, boundaries: PeriodAnalysis["boundaries"]) {
  const counts = outcomes.map((o) => pick(o).size);
  acc.min += Math.min(...counts);
  acc.max += Math.max(...counts);
  const union = new Set<string>();
  for (const o of outcomes) for (const id of pick(o)) union.add(id);
  for (const id of union) {
    const inAll = outcomes.every((o) => pick(o).has(id));
    if (inAll) {
      acc.established++;
      if (boundaries[id] !== "unresolved") boundaries[id] = "established";
    } else {
      acc.unresolved.push({ ref: id, reason: "order_dependent" });
      boundaries[id] = "unresolved";
    }
  }
}

export function analyzePeriod(
  artifact: CandidateChronologyArtifact,
  teams: ReadonlyMap<string, Team>,
  options: Partial<AnalysisOptions> = {},
): PeriodAnalysis {
  const opt = { ...DEFAULT_OPTIONS, ...options };
  const groups = openGroups(artifact);
  const eventStatus: PeriodAnalysis["eventStatus"] = {};
  const boundaries: PeriodAnalysis["boundaries"] = {};
  const membership: PeriodAnalysis["membership"] = {};
  const segments: SegmentReport[] = [];
  const excluded: { ref: string; reason: string }[] = [];
  const periodItems: UnresolvedItem[] = [];

  for (const id of artifact.unresolvedEvents) eventStatus[id] = { evaluated: false, reason: "unresolved_period" };
  if (artifact.basis === "unresolved") {
    periodItems.push({ ref: `period:${artifact.period}`, reason: "unresolved_period" });
  }
  for (const g of groups) {
    for (const id of g.members()) {
      if (!teams.has(id)) {
        eventStatus[id] = { evaluated: false, reason: "no_team_attribution" };
        excluded.push({ ref: id, reason: "no_team_attribution" });
      }
    }
  }

  const accs = {
    losses: { established: 0, unresolved: [] as UnresolvedItem[], min: 0, max: 0 },
    recs: { established: 0, unresolved: [] as UnresolvedItem[], min: 0, max: 0 },
    quick: { established: 0, unresolved: [] as UnresolvedItem[], min: 0, max: 0 },
  };
  // Distinct (losses, quick) tuples per segment for exact joint ratio enumeration.
  const tupleSets: Set<string>[] = [];
  let overflow: { first: number; reason: string } | null = null;

  let start = 0;
  let state: State = { team: null, since: null, start: null };
  outer: while (start < groups.length) {
    let end = start;
    let discarded = 0;
    for (;;) {
      const seg = groups.slice(start, end + 1);
      const prod = product(seg);
      if (seg.some((g) => g.size > opt.maxGroupSize) || prod > opt.maxSegmentProduct) {
        segments.push({
          firstGroup: start,
          lastGroup: groups.length - 1,
          product: prod,
          status: "cap_exceeded",
          evaluations: 0,
          discardedEvaluations: discarded,
          anchoredEnd: false,
        });
        overflow = { first: start, reason: "cap_exceeded" };
        break outer;
      }
      const outcomes = enumerate(seg, state, teams, opt.quickWindow);
      const ends = new Set(outcomes.map((o) => stateKey(o.end)));
      if (ends.size === 1 || end === groups.length - 1) {
        segments.push({
          firstGroup: start,
          lastGroup: end,
          product: prod,
          status: "evaluated",
          evaluations: outcomes.length,
          discardedEvaluations: discarded,
          anchoredEnd: ends.size === 1,
        });
        foldSets(outcomes, (o) => o.losses, accs.losses, boundaries);
        foldSets(outcomes, (o) => o.recs, accs.recs, boundaries);
        foldSets(outcomes, (o) => o.quick, accs.quick, {});
        tupleSets.push(new Set(outcomes.map((o) => `${o.losses.size}:${o.quick.size}`)));
        for (const g of seg) {
          for (const id of g.members()) {
            if (!teams.has(id)) continue;
            eventStatus[id] = { evaluated: true };
            const starts = new Set(outcomes.map((o) => o.member.get(id)));
            membership[id] =
              starts.size === 1 ? { status: "established", start: [...starts][0]! } : { status: "unresolved" };
          }
        }
        state = outcomes[0]!.end;
        start = end + 1;
        break;
      }
      discarded += outcomes.length;
      end++;
    }
  }

  if (overflow) {
    for (const g of groups.slice(overflow.first)) {
      for (const id of g.members()) {
        if (!teams.has(id)) continue;
        eventStatus[id] = { evaluated: false, reason: "cap_exceeded" };
        membership[id] = { status: "unresolved" };
      }
    }
    periodItems.push({ ref: `segment:${overflow.first}-${groups.length - 1}`, reason: "cap_exceeded" });
  }

  const statuses = Object.values(eventStatus);
  const evaluated = statuses.filter((s) => s.evaluated).length;
  const uniqueAccounted = artifact.completeness.accountedCount - artifact.duplicateIds.length;
  const completeness: Completeness = {
    eventsIn: artifact.completeness.inputCount,
    eventsAccounted: artifact.completeness.accountedCount,
    eventsEvaluated: evaluated,
    eventsNotEvaluated: statuses.length - evaluated,
    complete: artifact.completeness.complete && statuses.length === uniqueAccounted,
  };
  const prov: Provenance = {
    experimental: true,
    authoritative: false,
    contractVersion: CHRONOLOGY_CONTRACT_VERSION,
    inputFingerprints: [artifact.inputFingerprint],
  };
  const scope = `${artifact.matchId}/${artifact.period}`;
  const blocked = periodItems.length > 0;

  const count = (metric: string, acc: Acc): CountMetric => {
    const unresolved = [...acc.unresolved, ...periodItems];
    const range: Range = blocked
      ? { kind: "unavailable", reason: periodItems[0]!.reason }
      : { kind: "exact", min: acc.min, max: acc.max };
    return {
      ...prov,
      metric,
      scope,
      established: acc.established,
      unresolvedItems: unresolved.length,
      unresolved,
      range,
      excluded,
      completeness,
      status: statusOf(unresolved.length, range, completeness),
    };
  };

  return {
    ...prov,
    matchId: artifact.matchId,
    period: artifact.period,
    segments,
    boundaries,
    membership,
    eventStatus,
    losses: count("losses", accs.losses),
    recoveries: count("recoveries", accs.recs),
    quickRecoveries: count("quick_recoveries", accs.quick),
    quickRecoveryRate: ratio(
      scope,
      blocked ? null : tupleSets,
      blocked ? periodItems[0]!.reason : "",
      accs.quick.established,
      accs.losses.established,
      completeness,
      prov,
      opt.maxSegmentProduct,
    ),
  };
}

function statusOf(unresolved: number, range: Range, c: Completeness): MetricStatus {
  if (unresolved === 0 && range.kind === "exact" && c.complete && c.eventsNotEvaluated === 0) return "complete";
  if (range.kind === "exact") return "partial";
  return "unresolved";
}

function ratio(
  scope: string,
  tupleSets: Set<string>[] | null,
  blockedReason: string,
  numEst: number,
  denEst: number,
  completeness: Completeness,
  prov: Provenance,
  cap: number,
): RatioMetric {
  const base = {
    ...prov,
    metric: "quick_recovery_rate",
    scope,
    numeratorEstablished: numEst,
    denominatorEstablished: denEst,
    completeness,
  };
  const unavailable = (reason: string): RatioMetric => ({
    ...base,
    value: null,
    range: { kind: "unavailable", reason },
    status: "unresolved",
  });
  if (!tupleSets) return unavailable(blockedReason);
  // Joint enumeration over independent segments (proven by anchors): Cartesian
  // product of distinct per-segment (losses, quick) tuples. Exact, or unavailable.
  let joint = new Set<string>(["0:0"]);
  for (const ts of tupleSets) {
    const next = new Set<string>();
    for (const a of joint) {
      for (const b of ts) {
        const [al, aq] = a.split(":").map(Number);
        const [bl, bq] = b.split(":").map(Number);
        next.add(`${al! + bl!}:${aq! + bq!}`);
        if (next.size > cap) return unavailable("joint_space_exceeds_cap");
      }
    }
    joint = next;
  }
  const pairs = [...joint].map((k) => k.split(":").map(Number) as [number, number]);
  const zero = pairs.filter(([l]) => l === 0).length;
  if (zero === pairs.length) return unavailable("no_losses_in_any_order");
  if (zero > 0) return unavailable("denominator_zero_in_some_orders");
  const vals = pairs.map(([l, q]) => q / l);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const value = min === max ? min : null;
  const range: Range = { kind: "exact", min, max };
  return {
    ...base,
    value,
    range,
    status: value !== null && completeness.complete && completeness.eventsNotEvaluated === 0 ? "complete" : "partial",
  };
}

/**
 * Combine additive count metrics across periods/matches (independent scopes).
 * Exact only if every part is exact; any unavailable part makes the total unavailable.
 */
export function combineCounts(parts: readonly CountMetric[], scope: string): CountMetric {
  const allExact = parts.every((p) => p.range.kind === "exact");
  const range: Range = allExact
    ? {
        kind: "exact",
        min: parts.reduce((n, p) => n + (p.range as { min: number }).min, 0),
        max: parts.reduce((n, p) => n + (p.range as { max: number }).max, 0),
      }
    : { kind: "unavailable", reason: "component_unavailable" };
  const completeness: Completeness = {
    eventsIn: parts.reduce((n, p) => n + p.completeness.eventsIn, 0),
    eventsAccounted: parts.reduce((n, p) => n + p.completeness.eventsAccounted, 0),
    eventsEvaluated: parts.reduce((n, p) => n + p.completeness.eventsEvaluated, 0),
    eventsNotEvaluated: parts.reduce((n, p) => n + p.completeness.eventsNotEvaluated, 0),
    complete: parts.every((p) => p.completeness.complete),
  };
  const unresolved = parts.flatMap((p) => p.unresolved);
  return {
    experimental: true,
    authoritative: false,
    contractVersion: CHRONOLOGY_CONTRACT_VERSION,
    inputFingerprints: parts.flatMap((p) => p.inputFingerprints),
    metric: parts[0]?.metric ?? "unknown",
    scope,
    established: parts.reduce((n, p) => n + p.established, 0),
    unresolvedItems: unresolved.length,
    unresolved,
    range,
    excluded: parts.flatMap((p) => p.excluded),
    completeness,
    status: statusOf(unresolved.length, range, completeness),
  };
}
