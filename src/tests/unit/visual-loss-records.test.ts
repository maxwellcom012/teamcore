import { describe, expect, it } from "vitest";
import type { DefensiveTransitionRow } from "@/lib/team-transitions";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import {
  buildLossRecords,
  explicitLossClipSource,
  followUpFlow,
  evidenceOf,
  filterRecords,
  halfComparison,
  playerRows,
  reasonNodes,
  regainWindowSummary,
  squarify,
  zoneCounts,
  zoneOf,
  thirdOfZone,
} from "@/lib/visual-intelligence/loss-records";

function row(over: Partial<DefensiveTransitionRow> & { prov?: Partial<NonNullable<DefensiveTransitionRow["provenance"]>> } = {}): DefensiveTransitionRow {
  const { prov, ...rest } = over;
  return {
    sequenceId: Math.random().toString(36).slice(2),
    matchId: "m1",
    lossReason: "turnover_lost",
    lossThird: "middle",
    lossChannel: "central",
    loss: { x: 50, y: 50 },
    lossPlayerId: "p1",
    lossAction: "turnover_lost",
    defensiveActions: 0,
    recovered: false,
    concededLinked: false,
    outcome: "not_tagged",
    provenance: {
      lossEventId: "e1", period: "first_half", minute: 10, second: 0,
      nextEventId: null, nextEventType: null, nextEventSide: null, nextEventFamily: "none",
      regainEventId: null, regainIndexDistance: null, orderTied: false,
      videoStartMs: null, videoSourceId: null,
      ...prov,
    },
    ...rest,
  };
}

describe("LossRecord builder", () => {
  it("keeps one record per canonical loss and copies reason/outcome", () => {
    const rows = [row(), row({ lossReason: "unsuccessful_action", lossAction: "pass" }), row({ lossReason: "corner_conceded" })];
    const recs = buildLossRecords(rows);
    expect(recs).toHaveLength(3);
    expect(recs.map((r) => r.reasonLabel)).toEqual(["Turnover tagged", "Pass unsuccessful", "Corner conceded"]);
  });

  it("does not place unlocated losses and does not infer period", () => {
    const recs = buildLossRecords([row({ loss: null, lossThird: null, lossChannel: null, prov: { period: null } })]);
    expect(recs[0]?.zone).toBeNull();
    expect(recs[0]?.period).toBeNull();
    const ev = evidenceOf(recs);
    expect(ev.unlocated).toBe(1);
    expect(ev.periodUnknown).toBe(1);
    expect(zoneCounts(recs).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("video timing only when a finite start was recorded", () => {
    const recs = buildLossRecords([row({ prov: { videoStartMs: 1200, videoSourceId: "v1" } }), row()]);
    expect(recs.map((r) => r.videoTiming)).toEqual([true, false]);
  });
});

describe("18-zone grid", () => {
  it("nests exactly inside thirds and channels", () => {
    expect(zoneOf({ x: 10, y: 10 })).toBe(0);
    expect(zoneOf({ x: 90, y: 99.9 })).toBe(17);
    expect(thirdOfZone(zoneOf({ x: 50, y: 34 }))).toBe("middle");
    expect(thirdOfZone(zoneOf({ x: 50, y: 33 }))).toBe("defensive");
    expect(thirdOfZone(zoneOf({ x: 50, y: 67 }))).toBe("attacking");
  });
});

describe("regain window (event-index distance, not seconds)", () => {
  it("uncertified windows are withheld even with distance 5 or 6", () => {
    const recs = buildLossRecords([
      row({ recovered: true, outcome: "ball_recovered", prov: { regainEventId: "r", regainIndexDistance: 5 } }),
      row({ recovered: true, outcome: "ball_recovered", prov: { regainEventId: "r", regainIndexDistance: 6, orderTied: true } }),
      row(),
    ]);
    expect(recs.map((r) => r.regainWindow)).toEqual(["withheld", "withheld", "none"]);
    const s = regainWindowSummary(recs);
    expect(s).toMatchObject({ within5: 0, beyond5: 0, recovered: 2, withheld: 2 });
  });
});

describe("cross-filter consistency and conservation", () => {
  const recs = buildLossRecords([
    row({ lossPlayerId: "a", loss: { x: 10, y: 10 }, lossThird: "defensive" }),
    row({ lossPlayerId: "a", loss: { x: 90, y: 90 }, lossThird: "attacking", outcome: "ball_recovered", recovered: true }),
    row({ lossPlayerId: "b", lossReason: "offside", prov: { period: "second_half" } }),
    row({ lossPlayerId: null, loss: null, lossThird: null, prov: { period: null } }),
  ]);

  it("parts sum to the filtered total", () => {
    const f = filterRecords(recs, { playerId: "a" });
    expect(f).toHaveLength(2);
    expect(reasonNodes(f).reduce((a, n) => a + n.count, 0)).toBe(2);
    const p = playerRows(recs);
    expect(p.rows.reduce((a, r) => a + r.losses, 0) + p.untagged).toBe(recs.length);
    const ev = evidenceOf(recs);
    expect(ev.located + ev.unlocated).toBe(recs.length);
  });

  it("skipping a dimension keeps siblings visible", () => {
    const f = filterRecords(recs, { playerId: "a", outcome: "ball_recovered" }, ["playerId"]);
    expect(f).toHaveLength(1);
  });

  it("unknown period is selectable and never counted as a half", () => {
    expect(filterRecords(recs, { period: "__unknown" })).toHaveLength(1);
    const h = halfComparison(recs);
    expect(h).toMatchObject({ first: 2, second: 1, unknown: 1, available: true });
    expect(halfComparison(recs.filter((r) => r.period !== "second_half")).available).toBe(false);
  });
});

describe("transition provenance (additive, from loaded rows)", () => {
  const seq = (end: string) => ({
    sequence_id: "s1", match_id: "m1", end_reason: "turnover_lost", end_event_id: end,
    start_reason: "kick_off", startKnown: true, event_ids: [end], players_involved: [], event_count: 1, outcome: "lost",
    metrics: { endThird: "middle", endPoint: { x: 50, y: 50 } }, video: { status: "missing" },
  }) as never;
  const ev = (id: string, second: number, event_type: string, extra: Partial<TransitionEvent> = {}): TransitionEvent => ({
    id, match_id: "m1", period: "first_half", minute: 10, second, event_type, outcome: "successful", side: "own", player_id: "p", ...extra,
  });

  it("records loss, next and regain ids with index distance", () => {
    const events = [ev("L", 1, "turnover_lost", { video_start_ms: 900, video_source_id: "v" }), ev("D", 2, "clearance"), ev("R", 3, "interception")];
    const t = analyseTeamTransitions([seq("L")], events, 1);
    const p = t.defensive.rows[0]?.provenance;
    if (!p) throw new Error("Missing synthetic provenance");
    expect(t.defensive.rows[0]?.recovered).toBe(true);
    expect(p.lossEventId).toBe("L");
    expect(p.nextEventId).toBe("D");
    expect(p.regainEventId).toBe("R");
    expect(p.regainIndexDistance).toBe(2);
    expect(p.orderTied).toBe(false);
    expect(p.videoStartMs).toBe(900);
  });

  it("flags same-second ties and no recorded follow-up", () => {
    const t = analyseTeamTransitions([seq("L")], [ev("X", 1, "pass"), ev("L", 1, "turnover_lost")], 1);
    const p = t.defensive.rows[0]?.provenance;
    if (!p) throw new Error("Missing synthetic provenance");
    expect(p.orderTied).toBe(true);
    expect(p.nextEventId).toBeNull();
    expect(p.nextEventFamily).toBe("none");
  });
});

describe("treemap layout", () => {
  it("covers the area exactly", () => {
    const r = squarify([{ key: "a", value: 6 }, { key: "b", value: 3 }, { key: "c", value: 1 }], 100, 60);
    expect(r.reduce((s, x) => s + x.w * x.h, 0)).toBeCloseTo(6000, 6);
  });
});

import { timeline } from "@/lib/visual-intelligence/loss-records";
describe("timeline", () => {
  it("discloses implausible minutes instead of plotting them", () => {
    const recs = buildLossRecords([row({ prov: { minute: 399 } }), row({ prov: { minute: 12 } }), row({ prov: { minute: null } })]);
    const t = timeline(recs);
    expect(t.outOfRange).toBe(1);
    expect(t.unknownMinute).toBe(1);
    expect(t.periods.get("first_half")?.get(10)).toBe(1);
  });
});


describe("strict evidence and linked dimensions", () => {
  const certified = (distance: number, extra: Partial<DefensiveTransitionRow["provenance"]> = {}) => row({
    sequenceId: "seq", recovered: true, outcome: "ball_recovered", prov: {
      regainEventId: "r", regainIndexDistance: distance,
      regainOrderEvidence: { certified: true, validWindow: true, sequenceId: "seq", lossEventId: "e1", regainEventId: "r", lossIndex: 10, regainIndex: 10 + distance, windowStartIndex: 10, windowEndIndex: 20 },
      ...extra,
    },
  });
  it("confirmed quick regain requires exact valid window and max four intervening events", () => {
    const r = buildLossRecords([certified(5), certified(6), certified(0), certified(-1), certified(5, { orderTied: true }), certified(5, { period: null }), certified(5, { regainEventId: "wrong" })]);
    expect(r.map((x) => x.regainWindow)).toEqual(["within_5", "beyond_5", "withheld", "withheld", "withheld", "withheld", "withheld"]);
    expect(regainWindowSummary(r)).toMatchObject({ within5: 1, beyond5: 1, withheld: 5 });
  });
  it("requires exact explicit registered source without period fallback", () => {
    const source = { id: "v", match_id: "m1", period: "first_half", kind: "url" as const, source_url: "https://example.org/match.mp4", duration_ms: 5000, clock_offset_ms: 0, file_name: null, file_size: null, mime_type: null, label: null };
    const record = buildLossRecords([row({ prov: { videoStartMs: 1000, videoSourceId: "v" } })])[0];
    if (!record) throw new Error("Missing synthetic record");
    expect(explicitLossClipSource(record, [source])).toBe(source);
    expect(explicitLossClipSource({ ...record, videoSourceId: null }, [source])).toBeNull();
    expect(explicitLossClipSource({ ...record, videoSourceId: "missing" }, [source])).toBeNull();
    expect(explicitLossClipSource(record, [{ ...source, match_id: "wrong" }])).toBeNull();
    expect(explicitLossClipSource(record, [{ ...source, kind: "local_file" }])).toBeNull();
    expect(explicitLossClipSource(record, [{ ...source, source_url: "blob:temporary" }])).toBeNull();
    expect(explicitLossClipSource(record, [{ ...source, duration_ms: 900 }])).toBeNull();
    expect(explicitLossClipSource(record, [source, source])).toBeNull();
    expect(explicitLossClipSource({ ...record, videoStartMs: -1 }, [source])).toBeNull();
    expect(explicitLossClipSource({ ...record, videoStartMs: Infinity }, [source])).toBeNull();
    expect(explicitLossClipSource(record, [{ ...source, period: "second_half" }])).toBeNull();
    expect(explicitLossClipSource(record, [{ ...source, duration_ms: 1000 }])).toBeNull();
    expect(explicitLossClipSource(record, [{ ...source, duration_ms: NaN }])).toBeNull();
    expect(explicitLossClipSource(record, [{ ...source, duration_ms: null }])).not.toBeNull();
  });
  it("invalid coordinates and offsets stay unavailable; zero video offset is valid", () => {
    const r = buildLossRecords([row({ loss: { x: NaN, y: 1 }, prov: { videoStartMs: -1 } }), row({ prov: { videoStartMs: Infinity } }), row({ prov: { videoStartMs: 0, videoSourceId: "v" } })]);
    expect(r.map((x) => x.videoTiming)).toEqual([false, false, true]);
    expect(r[0]?.point).toBeNull();
    expect(evidenceOf(r)).toMatchObject({ videoLinked: 1, videoUnlinked: 2 });
  });
  it("does not fabricate a follow-up when its event ID or type is absent", () => {
    const r = buildLossRecords([row({ prov: { nextEventFamily: "own_regain" } }), row({ prov: { nextEventId: "n", nextEventType: "interception", nextEventFamily: "own_regain" } })]);
    expect(r.map((x) => x.nextFamily)).toEqual(["none", "own_regain"]);
    const f = followUpFlow(r);
    expect(f.left.reduce((sum, x) => sum + x.count, 0)).toBe(2);
    expect(f.right.reduce((sum, x) => sum + x.count, 0)).toBe(2);
  });
  it("accounts for a recorded follow-up whose type is unavailable without calling it a regain", () => {
    const records = buildLossRecords([row({ prov: { nextEventId: "exists", nextEventType: null, nextEventFamily: "own_regain" } })]);
    expect(records[0]?.nextEventId).toBe("exists");
    expect(records[0]?.nextFamily).toBe("other");
    expect(filterRecords(records, { nextFamily: "none" })).toHaveLength(0);
  });
  it("conserves unavailable timeline evidence and rejects non-finite clocks", () => {
    const records = buildLossRecords([row({ prov: { minute: NaN, second: Infinity } }), row({ prov: { minute: -1, second: 60 } }), row({ prov: { minute: 10, second: 0 } })]);
    const t = timeline(records);
    const plotted = [...t.periods.values()].reduce((sum, buckets) => sum + [...buckets.values()].reduce((a, b) => a + b, 0), 0);
    expect(plotted + t.unknownMinute + t.outOfRange).toBe(3);
    expect(records.map(r => r.second)).toEqual([null, null, 0]);
  });
  it("zero-result combined filters conserve every view and reset restores the full sample", () => {
    const records = buildLossRecords([row({ sequenceId: "one" }), row({ sequenceId: "two", lossPlayerId: null, loss: null, lossThird: null, lossChannel: null })]);
    const f = filterRecords(records, { eventId: "one", playerId: "missing" });
    expect(f).toHaveLength(0);
    expect(reasonNodes(f)).toEqual([]);
    expect(followUpFlow(f)).toEqual({ left: [], right: [] });
    expect(zoneCounts(f).reduce((a, b) => a + b, 0)).toBe(0);
    expect(playerRows(f)).toEqual({ rows: [], untagged: 0 });
    expect(filterRecords(records, {})).toHaveLength(2);
  });
  it("every chart conserves the same records across combined filters and event selection", () => {
    const records = buildLossRecords([row({ sequenceId: "a" }), row({ sequenceId: "b", lossAction: "pass" })]);
    const selection = { zone: 9, third: "middle" as const, reasonKey: "turnover_lost", lossAction: "turnover_lost", playerId: "p1", period: "first_half", minuteFrom: 10, minuteTo: 15, outcome: "not_tagged" as const, nextFamily: "none" as const, eventId: "a" };
    const filtered = filterRecords(records, selection);
    expect(filtered.map((x) => x.id)).toEqual(["a"]);
    expect(evidenceOf(filtered).losses).toBe(1);
    expect(zoneCounts(filtered).reduce((a, b) => a + b, 0)).toBe(1);
    expect(reasonNodes(filtered).reduce((a, b) => a + b.count, 0)).toBe(1);
    expect(playerRows(filtered).rows.reduce((a, b) => a + b.losses, 0)).toBe(1);
    expect(filterRecords(records, {})).toHaveLength(2);
  });
});
