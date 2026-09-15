// Analysis Readiness measures the tagging as stored — it never fills a gap.

import { describe, expect, it } from "vitest";
import {
  computeReadiness,
  computeReadinessOverview,
  readinessBand,
  type ReadinessEvent,
} from "@/lib/analysis-readiness";
import { metricConfidence, weakestConfidence } from "@/lib/metric-confidence";

let n = 0;
function ev(p: Partial<ReadinessEvent> = {}): ReadinessEvent {
  n += 1;
  return {
    id: `e${n}`,
    match_id: "m1",
    event_type: "pass",
    outcome: "successful",
    side: "own",
    player_id: "p1",
    related_player_id: "p2",
    period: "first_half",
    x_start: 40,
    y_start: 50,
    video_start_ms: 1000,
    body_part: null,
    set_piece: null,
    ...p,
  };
}

describe("computeReadiness", () => {
  it("returns no score when there is nothing tagged", () => {
    const r = computeReadiness([]);
    expect(r.events).toBe(0);
    expect(r.overallPct).toBeNull();
    expect(r.confidence).toBe("low");
  });

  it("scores fully tagged passes at 100%", () => {
    const rows = Array.from({ length: 40 }, () => ev());
    const r = computeReadiness(rows);
    expect(r.overallPct).toBe(100);
    expect(r.confidence).toBe("high");
    expect(r.gaps).toEqual([]);
  });

  it("counts a successful pass without a receiver as a receiver gap", () => {
    const rows = [
      ...Array.from({ length: 9 }, () => ev()),
      ev({ related_player_id: null }),
    ];
    const r = computeReadiness(rows);
    const receivers = r.dimensions.find((d) => d.key === "receivers")!;
    expect(receivers.expected).toBe(10);
    expect(receivers.present).toBe(9);
    expect(receivers.pct).toBe(90);
  });

  it("requires body part and set piece only on shooting actions", () => {
    const rows = [ev(), ev({ event_type: "shot", outcome: "on_target" })];
    const r = computeReadiness(rows);
    const bp = r.dimensions.find((d) => d.key === "body_part")!;
    expect(bp.expected).toBe(1);
    expect(bp.present).toBe(0);
    expect(bp.pct).toBe(0);
  });

  it("never reports more present than expected", () => {
    const rows = Array.from({ length: 5 }, () => ev());
    for (const d of computeReadiness(rows).dimensions) {
      expect(d.present).toBeLessThanOrEqual(d.expected);
    }
  });

  it("does not let missing video alone lower the confidence of the numbers", () => {
    const rows = Array.from({ length: 40 }, () => ev({ video_start_ms: null }));
    const r = computeReadiness(rows);
    expect(r.confidence).toBe("high");
    expect(r.dimensions.find((d) => d.key === "video")!.pct).toBe(0);
  });

  it("splits the overview per match and keeps the team total consistent", () => {
    const rows = [ev(), ev({ match_id: "m2" }), ev({ match_id: "m2" })];
    const o = computeReadinessOverview(
      [
        { id: "m1", label: "M1", kickoffAt: null },
        { id: "m2", label: "M2", kickoffAt: null },
      ],
      rows,
    );
    expect(o.team.events).toBe(3);
    expect(o.matches.map((m) => m.events)).toEqual([1, 2]);
  });

  it("bands the score for a coach", () => {
    expect(readinessBand(95)).toBe("ready");
    expect(readinessBand(70)).toBe("usable");
    expect(readinessBand(20)).toBe("incomplete");
    expect(readinessBand(null)).toBe("incomplete");
  });
});

describe("metricConfidence", () => {
  it("needs both completeness and sample size for high confidence", () => {
    expect(metricConfidence({ completenessPct: 100, sample: 40 }).level).toBe("high");
    expect(metricConfidence({ completenessPct: 100, sample: 12 }).level).toBe("medium");
    expect(metricConfidence({ completenessPct: 100, sample: 3 }).level).toBe("low");
    expect(metricConfidence({ completenessPct: 40, sample: 400 }).level).toBe("low");
  });

  it("reports the weakest input, never the average", () => {
    expect(weakestConfidence(["high", "medium", "low"])).toBe("low");
    expect(weakestConfidence(["high", "high"])).toBe("high");
  });
});
