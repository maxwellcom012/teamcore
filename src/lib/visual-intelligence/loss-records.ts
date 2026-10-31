// Visual Football Intelligence — "How do we lose possession?"
//
// ONE canonical dataset for every chart in the loss workspace. Records are
// built only from the Defending page's canonical transition rows
// (`analyseTeamTransitions(...).defensive.rows`), so the total here always
// equals the Defending page and AI Analyst. Nothing is re-derived: reason,
// outcome, location, third and channel are copied; provenance is copied.
//
// Honesty rules:
//   * Raw `turnover_lost` tag volume is a different metric and never mixed in.
//   * Unlocated losses are counted, never placed.
//   * Unknown period stays unknown — never inferred from the minute.
//   * Regain "within 5 actions" is an event-index distance in the existing
//     tagged order (index(regain) − index(loss) ≤ 5). Production order is not
//     certified, so that reading is always labelled provisional.
//   * "Video timing recorded" ≠ "clip exists"; the clip check happens against
//     registered sources at the moment of opening.

import type {
  DefensiveTransitionOutcome,
  DefensiveTransitionRow,
} from "@/lib/team-transitions";
import { RESTART_START_TYPES } from "@/lib/sequences/sequence-semantics";
import { CONCEDED_GOAL_TYPE } from "@/lib/matches/conceded-goal";

export const QUICK_REGAIN_MAX_INDEX_DISTANCE = 5;

export type LossThird = "defensive" | "middle" | "attacking";
export type LossChannel = "left" | "central" | "right";
export type NextEventFamily =
  | "own_regain"
  | "own_defensive"
  | "own_on_ball"
  | "restart"
  | "opponent_tag"
  | "conceded_goal"
  | "none";
export type RegainWindow = "within_5" | "beyond_5" | "none";

export interface LossRecord {
  id: string; // sequence id — unique per canonical loss
  matchId: string | null;
  playerId: string | null;
  reasonKey: string;
  reasonGroup: string;
  reasonLabel: string;
  outcome: DefensiveTransitionOutcome;
  /** Engine frame: x = width 0-100, y = length 0-100 toward our attack. */
  point: { x: number; y: number } | null;
  third: LossThird | null;
  channel: LossChannel | null;
  /** 0-17 on a 6 (length) × 3 (width) grid; null when unlocated. */
  zone: number | null;
  period: string | null;
  minute: number | null;
  second: number | null;
  lossEventId: string | null;
  nextEventId: string | null;
  nextEventType: string | null;
  nextFamily: NextEventFamily;
  regainEventId: string | null;
  regainIndexDistance: number | null;
  regainWindow: RegainWindow;
  orderTied: boolean;
  videoTiming: boolean;
  videoStartMs: number | null;
  videoSourceId: string | null;
}

const RESTARTS = new Set<string>(RESTART_START_TYPES);

const REASON_LABEL: Record<string, string> = {
  turnover_lost: "Turnover tagged",
  offside: "Offside",
  foul_committed: "Foul committed",
  corner_conceded: "Corner conceded",
};

const human = (v: string) => v.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Same key/label scheme as the Defending page reason list. */
export function reasonOf(row: Pick<DefensiveTransitionRow, "lossReason" | "lossAction">) {
  if (row.lossReason === "unsuccessful_action") {
    const action = row.lossAction ? human(row.lossAction) : "Action";
    return {
      key: `unsuccessful:${row.lossAction ?? "unknown"}`,
      group: "Failed action",
      label: `${action} unsuccessful`,
    };
  }
  const label = REASON_LABEL[row.lossReason] ?? human(row.lossReason);
  return { key: row.lossReason, group: label, label };
}

export const ZONE_COLS = 6; // along length
export const ZONE_ROWS = 3; // across width

/**
 * 18-zone grid. Length bands are 100/6 so every pair nests exactly inside the
 * engine's thirds; width bands equal the engine's left/central/right channels.
 */
export function zoneOf(p: { x: number; y: number }): number {
  const col = Math.min(ZONE_COLS - 1, Math.max(0, Math.floor((p.y / 100) * ZONE_COLS)));
  const row = Math.min(ZONE_ROWS - 1, Math.max(0, Math.floor((p.x / 100) * ZONE_ROWS)));
  return row * ZONE_COLS + col;
}

export function thirdOfZone(zone: number): LossThird {
  const col = zone % ZONE_COLS;
  return col < 2 ? "defensive" : col < 4 ? "middle" : "attacking";
}

function nextFamilyOf(row: DefensiveTransitionRow): NextEventFamily {
  const p = row.provenance;
  if (!p?.nextEventId) return "none";
  if (p.nextEventType === CONCEDED_GOAL_TYPE) return "conceded_goal";
  if (p.nextEventSide === "opponent") return "opponent_tag";
  if (p.regainEventId && p.regainEventId === p.nextEventId) return "own_regain";
  if (p.nextEventType && RESTARTS.has(p.nextEventType)) return "restart";
  if (row.defensiveActions > 0 && !row.recovered) return "own_defensive";
  return row.recovered ? "own_defensive" : "own_on_ball";
}

export function buildLossRecords(rows: readonly DefensiveTransitionRow[]): LossRecord[] {
  return rows.map((row) => {
    const p = row.provenance;
    const reason = reasonOf(row);
    const point = row.loss ? { x: row.loss.x, y: row.loss.y } : null;
    const dist = p?.regainIndexDistance ?? null;
    return {
      id: row.sequenceId,
      matchId: row.matchId,
      playerId: row.lossPlayerId,
      reasonKey: reason.key,
      reasonGroup: reason.group,
      reasonLabel: reason.label,
      outcome: row.outcome,
      point,
      third: row.lossThird,
      channel: row.lossChannel,
      zone: point ? zoneOf(point) : null,
      period: p?.period ?? null,
      minute: p?.minute ?? null,
      second: p?.second ?? null,
      lossEventId: p?.lossEventId ?? null,
      nextEventId: p?.nextEventId ?? null,
      nextEventType: p?.nextEventType ?? null,
      nextFamily: nextFamilyOf(row),
      regainEventId: p?.regainEventId ?? null,
      regainIndexDistance: dist,
      regainWindow:
        !row.recovered || dist == null
          ? "none"
          : dist <= QUICK_REGAIN_MAX_INDEX_DISTANCE
            ? "within_5"
            : "beyond_5",
      orderTied: p?.orderTied ?? false,
      videoTiming: p?.videoStartMs != null,
      videoStartMs: p?.videoStartMs ?? null,
      videoSourceId: p?.videoSourceId ?? null,
    };
  });
}

// -- Cross-filter ----------------------------------------------------------

export interface LossSelection {
  zone?: number;
  third?: LossThird;
  reasonKey?: string;
  playerId?: string;
  period?: string; // "__unknown" for unrecorded
  minuteFrom?: number;
  minuteTo?: number; // exclusive
  outcome?: DefensiveTransitionOutcome;
  matchId?: string;
}

export const UNKNOWN_PERIOD = "__unknown";

export type SelectionKey = keyof LossSelection;

/** Every dimension except `skip`, so a chart can show its own siblings. */
export function matchesSelection(r: LossRecord, s: LossSelection, skip?: SelectionKey[]): boolean {
  const on = (k: SelectionKey) => s[k] !== undefined && !skip?.includes(k);
  if (on("zone") && r.zone !== s.zone) return false;
  if (on("third") && r.third !== s.third) return false;
  if (on("reasonKey") && r.reasonKey !== s.reasonKey) return false;
  if (on("playerId") && r.playerId !== s.playerId) return false;
  if (on("period") && (r.period ?? UNKNOWN_PERIOD) !== s.period) return false;
  if (on("minuteFrom") || on("minuteTo")) {
    if (r.minute == null) return false;
    if (s.minuteFrom !== undefined && r.minute < s.minuteFrom) return false;
    if (s.minuteTo !== undefined && r.minute >= s.minuteTo) return false;
  }
  if (on("outcome") && r.outcome !== s.outcome) return false;
  if (on("matchId") && r.matchId !== s.matchId) return false;
  return true;
}

export function filterRecords(
  records: readonly LossRecord[],
  s: LossSelection,
  skip?: SelectionKey[],
): LossRecord[] {
  return records.filter((r) => matchesSelection(r, s, skip));
}

// -- Aggregations (all from the same array) -----------------------------------

export interface Evidence {
  losses: number;
  matches: number;
  located: number;
  unlocated: number;
  periodKnown: number;
  periodUnknown: number;
  videoTiming: number;
  noVideoTiming: number;
  orderTied: number;
  smallSample: boolean;
}

export const SMALL_SAMPLE = 30;

export function evidenceOf(records: readonly LossRecord[]): Evidence {
  const located = records.filter((r) => r.point).length;
  const periodKnown = records.filter((r) => r.period).length;
  const videoTiming = records.filter((r) => r.videoTiming).length;
  return {
    losses: records.length,
    matches: new Set(records.map((r) => r.matchId).filter(Boolean)).size,
    located,
    unlocated: records.length - located,
    periodKnown,
    periodUnknown: records.length - periodKnown,
    videoTiming,
    noVideoTiming: records.length - videoTiming,
    orderTied: records.filter((r) => r.orderTied).length,
    smallSample: records.length < SMALL_SAMPLE,
  };
}

export function countBy<K extends string | number>(
  records: readonly LossRecord[],
  keyOf: (r: LossRecord) => K | null,
): Map<K, number> {
  const m = new Map<K, number>();
  for (const r of records) {
    const k = keyOf(r);
    if (k === null) continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function zoneCounts(records: readonly LossRecord[]): number[] {
  const out = new Array<number>(ZONE_COLS * ZONE_ROWS).fill(0);
  for (const r of records) if (r.zone != null) out[r.zone]! += 1;
  return out;
}

export interface ReasonNode {
  key: string;
  label: string;
  group: string;
  count: number;
}

export function reasonNodes(records: readonly LossRecord[]): ReasonNode[] {
  const m = new Map<string, ReasonNode>();
  for (const r of records) {
    const n = m.get(r.reasonKey) ?? { key: r.reasonKey, label: r.reasonLabel, group: r.reasonGroup, count: 0 };
    n.count += 1;
    m.set(r.reasonKey, n);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

export interface FlowLink {
  from: string;
  to: string;
  count: number;
}

/** Reason group → next recorded event family → canonical outcome. */
export function followUpFlow(records: readonly LossRecord[]): { left: FlowLink[]; right: FlowLink[] } {
  const left = new Map<string, number>();
  const right = new Map<string, number>();
  for (const r of records) {
    const a = `${r.reasonGroup}|${r.nextFamily}`;
    const b = `${r.nextFamily}|${r.outcome}`;
    left.set(a, (left.get(a) ?? 0) + 1);
    right.set(b, (right.get(b) ?? 0) + 1);
  }
  const unpack = (m: Map<string, number>) =>
    [...m].map(([k, count]) => {
      const [from, to] = k.split("|") as [string, string];
      return { from, to, count };
    });
  return { left: unpack(left), right: unpack(right) };
}

export interface RegainWindowSummary {
  recovered: number;
  within5: number;
  beyond5: number;
  /** Recovered losses whose window contains a same-clock tie. */
  within5Tied: number;
  /** Always true in production: tagged order is not certified. */
  provisional: true;
}

export function regainWindowSummary(records: readonly LossRecord[]): RegainWindowSummary {
  let within5 = 0;
  let beyond5 = 0;
  let within5Tied = 0;
  for (const r of records) {
    if (r.regainWindow === "within_5") {
      within5++;
      if (r.orderTied) within5Tied++;
    } else if (r.regainWindow === "beyond_5") beyond5++;
  }
  return { recovered: within5 + beyond5, within5, beyond5, within5Tied, provisional: true };
}

export const MINUTE_BUCKET = 5;

/** Recorded minute buckets per recorded period. Unknown minute counted apart. */
export function timeline(records: readonly LossRecord[]) {
  const periods = new Map<string, Map<number, number>>();
  let unknownMinute = 0;
  for (const r of records) {
    if (r.minute == null) {
      unknownMinute++;
      continue;
    }
    const p = r.period ?? UNKNOWN_PERIOD;
    const b = Math.floor(r.minute / MINUTE_BUCKET) * MINUTE_BUCKET;
    const m = periods.get(p) ?? new Map<number, number>();
    m.set(b, (m.get(b) ?? 0) + 1);
    periods.set(p, m);
  }
  return { periods, unknownMinute };
}

/** Half comparison only from recorded periods; null when either half is absent. */
export function halfComparison(records: readonly LossRecord[]) {
  const first = records.filter((r) => r.period === "first_half").length;
  const second = records.filter((r) => r.period === "second_half").length;
  const unknown = records.filter((r) => !r.period).length;
  return { first, second, unknown, available: first > 0 && second > 0 };
}

export function playerRows(records: readonly LossRecord[]) {
  const m = new Map<string, { playerId: string; losses: number; thirds: Record<LossThird, number>; unlocated: number }>();
  let untagged = 0;
  for (const r of records) {
    if (!r.playerId) {
      untagged++;
      continue;
    }
    const row = m.get(r.playerId) ?? {
      playerId: r.playerId,
      losses: 0,
      thirds: { defensive: 0, middle: 0, attacking: 0 },
      unlocated: 0,
    };
    row.losses++;
    if (r.third) row.thirds[r.third]++;
    else row.unlocated++;
    m.set(r.playerId, row);
  }
  return { rows: [...m.values()].sort((a, b) => b.losses - a.losses || a.playerId.localeCompare(b.playerId)), untagged };
}

// -- Treemap layout (squarified) --------------------------------------------

export interface TreeRect {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function squarify(
  items: readonly { key: string; value: number }[],
  width: number,
  height: number,
): TreeRect[] {
  const data = items.filter((i) => i.value > 0);
  const total = data.reduce((s, i) => s + i.value, 0);
  if (total === 0) return [];
  const scale = (width * height) / total;
  const out: TreeRect[] = [];
  let x = 0, y = 0, w = width, h = height;
  let row: { key: string; area: number }[] = [];
  const worst = (r: { area: number }[], side: number) => {
    const s = r.reduce((a, b) => a + b.area, 0);
    const max = Math.max(...r.map((i) => i.area));
    const min = Math.min(...r.map((i) => i.area));
    return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min));
  };
  const layout = () => {
    const s = row.reduce((a, b) => a + b.area, 0);
    if (w >= h) {
      const rw = s / h;
      let cy = y;
      for (const i of row) { const ih = i.area / rw; out.push({ key: i.key, x, y: cy, w: rw, h: ih }); cy += ih; }
      x += rw; w -= rw;
    } else {
      const rh = s / w;
      let cx = x;
      for (const i of row) { const iw = i.area / rh; out.push({ key: i.key, x: cx, y, w: iw, h: rh }); cx += iw; }
      y += rh; h -= rh;
    }
    row = [];
  };
  for (const item of data) {
    const next = { key: item.key, area: item.value * scale };
    const side = Math.min(w, h);
    if (row.length === 0 || worst([...row, next], side) <= worst(row, side)) row.push(next);
    else { layout(); row.push(next); }
  }
  if (row.length) layout();
  return out;
}
