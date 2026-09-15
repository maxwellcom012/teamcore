// Phase: analytical refinement — spatial sequence metrics, distributions,
// final-third entry quality, loss → regain pairing and style fingerprint.
//
// These tests defend the honesty rules, not just the arithmetic:
// nothing may report a confident number from data that was never tagged.

import { describe, expect, it } from "vitest";

import {
  aggregateSequences,
  reconstructSequences,
  type MatchSequence,
  type SequenceInputEvent,
  type SequenceMatchContext,
} from "@/lib/sequences";
import { analysePossessionLoss } from "@/lib/team-possession-loss";
import { buildTeamStyleFingerprint, MIN_AXIS_SAMPLE } from "@/lib/team-style";

// In the stored frame `x` runs along the pitch length and `y` across its
// width; the engine maps them into its own oriented frame.
const orientation = { firstHalf: "btt", secondHalf: "ttb" } as const;

const context: SequenceMatchContext[] = [
  {
    matchId: "m1",
    label: "TEST vs SHABANA",
    competition: "league",
    venue: "home",
    kickoffAt: "2026-04-01T15:00:00Z",
    seasonId: "s1",
  },
];

let n = 0;
function ev(patch: Partial<SequenceInputEvent> = {}): SequenceInputEvent {
  n++;
  return {
    id: `e${n}`,
    match_id: "m1",
    period: "first_half",
    minute: n,
    second: 0,
    clock_ms: null,
    video_start_ms: null,
    event_type: "pass",
    outcome: "successful",
    side: "own",
    player_id: "p1",
    related_player_id: "p2",
    x_start: 20,
    y_start: 20,
    x_end: 30,
    y_end: 40,
    parent_event_id: null,
    tagged_at: `2026-04-01T15:0${n % 10}:00Z`,
    created_at: `2026-04-01T15:0${n % 10}:00Z`,
    deleted_at: null,
    ...patch,
  } as SequenceInputEvent;
}

function build(events: readonly SequenceInputEvent[]) {
  return reconstructSequences({ events, orientation });
}

describe("spatial sequence metrics", () => {
  it("measures progression and verticality from coordinates only", () => {
    const events = [
      ev({ x_start: 10, y_start: 50, x_end: 40, y_end: 50 }),
      ev({ x_start: 40, y_start: 50, x_end: 70, y_end: 50, player_id: "p2" }),
    ];
    const { sequences } = build(events);
    const m = sequences[0]!.metrics;

    expect(m.maxAttackingProgress).toBe(70);
    expect(m.progressionDistance).toBe(60);
    // Straight up the pitch every action.
    expect(m.verticality).toBeCloseTo(1, 5);
  });

  it("never invents progression when coordinates are missing", () => {
    const { sequences } = build([
      ev({ x_start: null, y_start: null, x_end: null, y_end: null }),
    ]);
    const m = sequences[0]!.metrics;
    expect(m.progressionDistance).toBeNull();
    expect(m.maxAttackingProgress).toBeNull();
    expect(m.actionsToFinalThird).toBeNull();
  });

  it("reports 'never reached' as null, not as a large action count", () => {
    const { sequences } = build([ev({ x_start: 10, y_start: 50, x_end: 20, y_end: 50 })]);
    expect(sequences[0]!.metrics.finalThirdEntry).toBe(false);
    expect(sequences[0]!.metrics.actionsToFinalThird).toBeNull();
  });
});

describe("aggregate distributions and final-third quality", () => {
  const { sequences } = build([
    ev({ x_start: 20, y_start: 40, x_end: 75, y_end: 45 }),
    ev({ x_start: 75, y_start: 45, x_end: 95, y_end: 48, player_id: "p2", event_type: "shot", outcome: "successful" }),
  ]);
  const agg = aggregateSequences(sequences, context);

  it("buckets passes per sequence over the full population", () => {
    const totalInBuckets = agg.distributions.passesPerSequence.reduce((a, b) => a + b.count, 0);
    expect(totalInBuckets).toBe(agg.summary.total);
  });

  it("separates sequences that never reached the final third", () => {
    const buckets = agg.distributions.actionsToFinalThird;
    expect(buckets.find((b) => b.key === "none")).toBeDefined();
    expect(buckets.reduce((a, b) => a + b.count, 0)).toBe(agg.summary.total);
  });

  it("puts the total row first in final-third quality and measures over entries", () => {
    const all = agg.finalThirdQuality[0]!;
    expect(all.channel).toBe("all");
    expect(all.entries).toBeGreaterThan(0);
    expect(all.shotRate.measurable).toBe(all.entries);
  });
});

describe("possession loss → regain", () => {
  it("pairs a loss with the next own regain and counts tagged actions", () => {
    const events = [
      ev({ id: "L1", x_start: 50, y_start: 40, x_end: 55, y_end: 50, outcome: "unsuccessful" }),
      ev({ id: "R1", event_type: "interception", outcome: "successful", x_start: 52, y_start: 45, x_end: 52, y_end: 45 }),
      ev({ id: "R2", x_start: 52, y_start: 45, x_end: 80, y_end: 60 }),
    ];
    const { sequences } = build(events);
    const result = analysePossessionLoss({
      sequences,
      eventsByMatch: new Map([["m1", events]]),
      orientationByMatch: new Map([["m1", orientation]]),
    });

    expect(result.losses).toBeGreaterThan(0);
    const pair = result.pairs[0]!;
    expect(pair.regainKind).toBe("regain");
    expect(pair.actionsToRegain).not.toBeNull();
    expect(pair.regainWithinWindow).toBe(true);
  });

  it("normalizes loss risk by our own tagged actions, never by an invented total", () => {
    const events = [ev({ outcome: "unsuccessful", x_start: 20, y_start: 50, x_end: 25, y_end: 52 })];
    const { sequences } = build(events);
    const result = analysePossessionLoss({
      sequences,
      eventsByMatch: new Map([["m1", events]]),
      orientationByMatch: new Map([["m1", orientation]]),
    });
    for (const zone of result.zoneRisk) {
      if (zone.ownActions === 0) expect(zone.risk.value).toBeNull();
      else expect(zone.risk.value).toBeLessThanOrEqual(1);
    }
  });

  it("does not treat a period end as a ball loss", () => {
    const events = [ev({ outcome: "successful", x_start: 20, y_start: 50, x_end: 40, y_end: 52 })];
    const { sequences } = build(events);
    const result = analysePossessionLoss({
      sequences,
      eventsByMatch: new Map([["m1", events]]),
      orientationByMatch: new Map([["m1", orientation]]),
    });
    expect(result.losses).toBe(0);
  });
});

describe("team style fingerprint", () => {
  it("marks axes unavailable below the minimum sample instead of showing zero", () => {
    const { sequences } = build([ev({ x_start: 20, y_start: 50, x_end: 45, y_end: 52 })]);
    const fp = buildTeamStyleFingerprint(aggregateSequences(sequences, context));
    expect(fp.sequences).toBeLessThan(MIN_AXIS_SAMPLE);
    for (const axis of fp.axes) {
      if (!axis.available) {
        expect(axis.value).toBeNull();
        expect(axis.unavailableReason).toBeTruthy();
      }
    }
  });

  it("gives no consistency verdict below three matches", () => {
    const { sequences } = build([ev({ x_start: 20, y_start: 50, x_end: 45, y_end: 52 })]);
    const fp = buildTeamStyleFingerprint(aggregateSequences(sequences, context));
    for (const metric of fp.consistency) {
      if (metric.matches < 3) expect(metric.verdict).toBe("unavailable");
    }
  });

  it("keeps every axis value inside 0..100 when available", () => {
    const many: SequenceInputEvent[] = [];
    for (let i = 0; i < 60; i++) {
      many.push(ev({ x_start: 15, y_start: 20, x_end: 80, y_end: 40 }));
      many.push(ev({ outcome: "unsuccessful", x_start: 80, y_start: 40, x_end: 82, y_end: 45 }));
    }
    const { sequences } = build(many);
    const fp = buildTeamStyleFingerprint(aggregateSequences(sequences, context));
    for (const axis of fp.axes) {
      if (axis.value !== null) {
        expect(axis.value).toBeGreaterThanOrEqual(0);
        expect(axis.value).toBeLessThanOrEqual(100);
      }
    }
  });
});
