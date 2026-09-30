import { describe, expect, it } from "vitest";
import {
  entryChannels,
  filterSequences,
  fullSequenceClipWindow,
  sequenceBreakdown,
  sequenceEffectiveness,
  sequenceEnding,
  sequenceEndBucket,
  startFunnel,
  unclassifiedReason,
  type MatchSequence,
} from "@/lib/sequences";
import { applyQuickPreset, EMPTY_FILTER_STATE, toSequenceFilter } from "@/components/matches/sequences/sequence-filters";

function seq(id: string, over: Partial<MatchSequence> = {}, m: Partial<MatchSequence["metrics"]> = {}): MatchSequence {
  return {
    sequence_id: id, match_id: "m1", period: "first_half", index: 1,
    start_event_id: "e1", end_event_id: "e2",
    start_time: { minute: 1, second: 0 }, end_time: { minute: 1, second: 10 },
    start_reason: "goal_kick", startKnown: true, end_reason: "turnover_lost",
    transition_status: "clean", event_ids: ["e1", "e2"], event_count: 2,
    players_involved: ["p1"], sequence_type: "build_up", outcome: "turnover",
    metrics: {
      totalEvents: 2, onBallActions: 2, passes: 1, completedPasses: 1, unsuccessfulPasses: 0,
      undecidedPasses: 0, dribbles: 0, progressiveActions: 0, thirdsEntered: 0,
      finalThirdEntry: false, boxEntry: false, entryChannel: null, finalThirdChannel: null,
      maxAttackingProgress: 30, progressionDistance: 10, verticality: null, actionsToFinalThird: null,
      shots: 0, shotsOnTarget: 0, goals: 0, startThird: "defensive", endThird: "defensive",
      startPoint: { x: 50, y: 10 }, endPoint: { x: 50, y: 30 }, missingSpatialData: false,
      durationSeconds: null, timingReliable: false, ...m,
    },
    video: { status: "unavailable", startMs: null, endMs: null, sourceIds: [], eventsWithTiming: 0, totalEvents: 2 },
    confidence: { level: "medium", reasons: [] },
    order: { confidence: "tag_order", totalEvents: 2, eventsWithVideo: 0, eventsWithClockMs: 0, eventsWithClock: 2, distinctTimeSlots: 1, largestSharedSlot: 1, videoTimingIncomplete: false, suspiciousTimingBoundary: false, warnings: [] },
    fast_attack: null,
    ...over,
  } as MatchSequence;
}

const goal = seq("g", { outcome: "goal", end_reason: "goal", sequence_type: "transition_to_attack", start_reason: "interception" },
  { finalThirdEntry: true, boxEntry: true, entryChannel: "left", finalThirdChannel: "central", shots: 1, shotsOnTarget: 1, goals: 1, startThird: "middle", endThird: "attacking" });
const lost = seq("l");
const gap = seq("gap", { end_reason: "possession_gap", outcome: "stopped", startKnown: false, start_reason: "unknown" }, { finalThirdEntry: true, finalThirdChannel: null, endThird: "attacking", startThird: "middle" });
const noCoords = seq("nc", { sequence_type: "unclassified", outcome: "progression", end_reason: "restart_by_us" }, { finalThirdEntry: null, boxEntry: null, missingSpatialData: true, startPoint: null, startThird: null, endThird: null });
const all = [goal, lost, gap, noCoords];

describe("sequence insights", () => {
  it("effectiveness groups by type with measurable denominators", () => {
    const rows = sequenceEffectiveness(all);
    const bu = rows.find((r) => r.group === "build_up")!;
    expect(bu.total).toBe(2);
    const tr = rows.find((r) => r.group === "transition")!;
    expect([tr.withGoal, tr.goalRate.value]).toEqual([1, 1]);
    const un = rows.find((r) => r.group === "unclassified")!;
    expect(un.finalThirdRate.measurable).toBe(0);
    expect(un.finalThirdRate.value).toBeNull();
  });
  it("breakdown buckets and separates data-ends", () => {
    expect(sequenceEndBucket(goal)).toBe("goal");
    expect(sequenceEndBucket(lost)).toBe("negative");
    expect(sequenceEndBucket(gap)).toBe("data_ends");
    expect(sequenceEndBucket(noCoords)).toBe("unknown");
    const how = sequenceBreakdown(all, "how");
    expect(how.map((r) => r.key)).toEqual(["restart", "regain", "unknown"]);
  });
  it("funnel counts per start third", () => {
    const mid = startFunnel(all).find((r) => r.start === "middle")!;
    expect(mid.total).toBe(2);
    expect(mid.finalThird.count).toBe(2);
    expect(mid.goal.count).toBe(1);
  });
  it("entry channels never invent a channel", () => {
    const c = entryChannels(all);
    expect(c.finalThird).toMatchObject({ central: 1, unknown: 1, measurable: 1 });
    expect(c.box.left).toBe(1);
  });
  it("channel filter and presets reuse the engine filter", () => {
    const f = toSequenceFilter({ ...EMPTY_FILTER_STATE, channel: "box:left" });
    expect(filterSequences(all, f).map((s) => s.sequence_id)).toEqual(["g"]);
    const t = applyQuickPreset({ ...EMPTY_FILTER_STATE, period: "first_half", outcome: "goal" }, "turnovers");
    expect(t.period).toBe("first_half");
    expect(filterSequences(all, toSequenceFilter(t)).map((s) => s.sequence_id)).toEqual(["l"]);
  });
  it("honesty labels", () => {
    expect(unclassifiedReason(noCoords)).toBe("missing_coordinates");
    expect(unclassifiedReason(lost)).toBeNull();
    expect(sequenceEnding(gap)).toBe("data_ends");
    expect(sequenceEnding(noCoords)).toBe("tactical");
  });
  it("full sequence clip window", () => {
    expect(fullSequenceClipWindow([{ period: "first_half" }]).status).toBe("no-timing");
    expect(fullSequenceClipWindow([
      { period: "first_half", video_start_ms: 1000, video_source_id: "a" },
      { period: "first_half", video_start_ms: 5000, video_source_id: "b" },
    ]).status).toBe("mixed-sources");
    expect(fullSequenceClipWindow([
      { period: "first_half", video_start_ms: 9000, video_end_ms: 12000, video_source_id: "a" },
      { period: "first_half" },
      { period: "first_half", video_start_ms: 4000, video_source_id: "a" },
    ])).toMatchObject({ status: "ready", startMs: 4000, endMs: 12000, timedEvents: 2 });
  });
});
