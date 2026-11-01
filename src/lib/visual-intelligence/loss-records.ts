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
import { isSafeVideoUrl, type VideoSourceRow } from "@/lib/matches/video-sync";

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
  | "other"
  | "none";
export type RegainWindow = "within_5" | "beyond_5" | "withheld" | "none";

export interface LossRecord {
  id: string; // sequence id — unique per canonical loss
  matchId: string | null;
  playerId: string | null;
  lossAction: string | null;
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
  videoLinked: boolean;
}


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
  return p.nextEventType ? p.nextEventFamily : "other";
}

/** Certification must bind this exact canonical loss and its entire valid window. */
export function certifiedRegainDistance(row: DefensiveTransitionRow): number | null {
  const p = row.provenance;
  const e = p?.regainOrderEvidence;
  if (!row.recovered || !p?.period || !p.lossEventId || !p.regainEventId || !e ||
      e.certified !== true || e.validWindow !== true || p.orderTied ||
      e.sequenceId !== row.sequenceId || e.lossEventId !== p.lossEventId || e.regainEventId !== p.regainEventId) return null;
  const indices = [e.lossIndex, e.regainIndex, e.windowStartIndex, e.windowEndIndex];
  if (!indices.every((i) => Number.isInteger(i) && i >= 0) ||
      e.windowStartIndex > e.lossIndex || e.lossIndex >= e.regainIndex || e.regainIndex > e.windowEndIndex) return null;
  const distance = e.regainIndex - e.lossIndex;
  return distance === p.regainIndexDistance ? distance : null;
}

/** No period/match fallback and no device-local source. Offset is into the explicit source. */
export function explicitRegisteredClipSource(reference: {
  eventId: string | null; matchId: string | null; sourceId: string | null;
  startMs: number | null; period?: string | null;
}, sources: readonly VideoSourceRow[]): VideoSourceRow | null {
  if (!reference.eventId || !reference.matchId || !reference.sourceId || reference.startMs == null ||
      !Number.isFinite(reference.startMs) || reference.startMs < 0) return null;
  const matches = sources.filter((s) => s.id === reference.sourceId && s.match_id === reference.matchId);
  if (matches.length !== 1) return null;
  const source = matches[0];
  if (reference.period && source?.period !== reference.period) return null;
  if (!source || (source.kind !== "server" && source.kind !== "url") || !source.source_url || !isSafeVideoUrl(source.source_url)) return null;
  if (source.duration_ms != null && (!Number.isFinite(source.duration_ms) || source.duration_ms <= reference.startMs)) return null;
  return source;
}

export function explicitLossClipSource(record: LossRecord, sources: readonly VideoSourceRow[]): VideoSourceRow | null {
  return explicitRegisteredClipSource({ eventId: record.lossEventId, matchId: record.matchId,
    sourceId: record.videoSourceId, startMs: record.videoStartMs, period: record.period }, sources);
}

/** This label describes only the canonical window, not the existence of a next row. */
export const LOSS_OUTCOME_LABEL = {
  ball_recovered: "Tagged regain",
  goal_conceded: "Conceded goal linked",
  defensive_action_only: "Defensive action only",
  not_tagged: "No classified window response",
} satisfies Record<DefensiveTransitionOutcome, string>;

export function buildLossRecords(rows: readonly DefensiveTransitionRow[]): LossRecord[] {
  return rows.map((row) => {
    const p = row.provenance;
    const reason = reasonOf(row);
    const point = row.loss && [row.loss.x, row.loss.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 100)
      ? { x: row.loss.x, y: row.loss.y } : null;
    const dist = certifiedRegainDistance(row);
    const videoStartMs = typeof p?.videoStartMs === "number" && Number.isFinite(p.videoStartMs) && p.videoStartMs >= 0 ? p.videoStartMs : null;
    return {
      id: row.sequenceId,
      matchId: row.matchId,
      playerId: row.lossPlayerId,
      lossAction: row.lossAction,
      reasonKey: reason.key,
      reasonGroup: reason.group,
      reasonLabel: reason.label,
      outcome: row.outcome,
      point,
      third: point ? row.lossThird : null,
      channel: point ? row.lossChannel : null,
      zone: point ? zoneOf(point) : null,
      period: p?.period ?? null,
      minute: typeof p?.minute === "number" && Number.isFinite(p.minute) ? p.minute : null,
      second: typeof p?.second === "number" && Number.isFinite(p.second) && p.second >= 0 && p.second < 60 ? p.second : null,
      lossEventId: p?.lossEventId ?? null,
      nextEventId: p?.nextEventId ?? null,
      nextEventType: p?.nextEventType ?? null,
      nextFamily: nextFamilyOf(row),
      regainEventId: p?.regainEventId ?? null,
      regainIndexDistance: dist,
      regainWindow:
        !row.recovered ? "none" : dist == null
          ? "withheld"
          : dist <= QUICK_REGAIN_MAX_INDEX_DISTANCE
            ? "within_5"
            : "beyond_5",
      orderTied: p?.orderTied ?? false,
      videoTiming: videoStartMs != null,
      videoLinked: videoStartMs != null && !!p?.videoSourceId && !!p.lossEventId,
      videoStartMs,
      videoSourceId: p?.videoSourceId ?? null,
    };
  });
}

// -- Cross-filter ----------------------------------------------------------

export interface LossSelection {
  zone?: number;
  third?: LossThird;
  reasonKey?: string;
  lossAction?: string;
  eventId?: string;
  nextFamily?: NextEventFamily;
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
  if (on("lossAction") && (r.lossAction ?? "__unknown") !== s.lossAction) return false;
  if (on("eventId") && r.id !== s.eventId) return false;
  if (on("nextFamily") && r.nextFamily !== s.nextFamily) return false;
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
  videoLinked: number;
  videoUnlinked: number;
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
    videoLinked: records.filter((r) => r.videoLinked).length,
    videoUnlinked: records.filter((r) => !r.videoLinked).length,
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
  for (const r of records) if (r.zone != null) out[r.zone] = (out[r.zone] ?? 0) + 1;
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
  withheld: number;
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
  const withheld = records.filter((r) => r.regainWindow === "withheld").length;
  return { recovered: within5 + beyond5 + withheld, within5, beyond5, within5Tied, provisional: true, withheld };
}

export const MINUTE_BUCKET = 5;
/** Recorded minutes above this are kept out of the chart and disclosed, never corrected. */
export const MAX_PLOTTED_MINUTE = 130;

/** Recorded minute buckets per recorded period. Unknown minute counted apart. */
export function timeline(records: readonly LossRecord[]) {
  const periods = new Map<string, Map<number, number>>();
  let unknownMinute = 0;
  let outOfRange = 0;
  for (const r of records) {
    if (r.minute == null) {
      unknownMinute++;
      continue;
    }
    if (!Number.isFinite(r.minute) || r.minute < 0 || r.minute > MAX_PLOTTED_MINUTE) {
      outOfRange++;
      continue;
    }
    const p = r.period ?? UNKNOWN_PERIOD;
    const b = Math.floor(r.minute / MINUTE_BUCKET) * MINUTE_BUCKET;
    const m = periods.get(p) ?? new Map<number, number>();
    m.set(b, (m.get(b) ?? 0) + 1);
    periods.set(p, m);
  }
  return { periods, unknownMinute, outOfRange };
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
