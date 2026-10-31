import { describe, expect, it } from "vitest";
import type { DefensiveTransitionRow } from "@/lib/team-transitions";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import {
  buildLossRecords,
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
    expect(recs[0]!.zone).toBeNull();
    expect(recs[0]!.period).toBeNull();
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
  it("≤5 is within, 6 is beyond, no regain is none, always provisional", () => {
    const recs = buildLossRecords([
      row({ recovered: true, outcome: "ball_recovered", prov: { regainEventId: "r", regainIndexDistance: 5 } }),
      row({ recovered: true, outcome: "ball_recovered", prov: { regainEventId: "r", regainIndexDistance: 6, orderTied: true } }),
      row(),
    ]);
    expect(recs.map((r) => r.regainWindow)).toEqual(["within_5", "beyond_5", "none"]);
    const s = regainWindowSummary(recs);
    expect(s).toMatchObject({ within5: 1, beyond5: 1, recovered: 2, provisional: true });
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
    const p = t.defensive.rows[0]!.provenance!;
    expect(t.defensive.rows[0]!.recovered).toBe(true);
    expect(p.lossEventId).toBe("L");
    expect(p.nextEventId).toBe("D");
    expect(p.regainEventId).toBe("R");
    expect(p.regainIndexDistance).toBe(2);
    expect(p.orderTied).toBe(false);
    expect(p.videoStartMs).toBe(900);
  });

  it("flags same-second ties and no recorded follow-up", () => {
    const t = analyseTeamTransitions([seq("L")], [ev("X", 1, "pass"), ev("L", 1, "turnover_lost")], 1);
    const p = t.defensive.rows[0]!.provenance!;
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
