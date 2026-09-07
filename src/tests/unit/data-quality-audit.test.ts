import { describe, expect, it } from "vitest";
import {
  buildDataQualityAudit,
  buildOutcomeRows,
  buildShotAudit,
  pct,
} from "@/lib/data-quality";
import type { DataQualityDataset, QualityEventRow } from "@/lib/data-quality";

const ev = (o: Partial<QualityEventRow> & { id: string; event_type: string }): QualityEventRow => ({
  match_id: "m1",
  outcome: null,
  side: "own",
  player_id: "p1",
  period: "first_half",
  minute: 10,
  second: 0,
  x_start: 50,
  y_start: 50,
  x_end: null,
  y_end: null,
  video_start_ms: 1000,
  ...o,
});

const dataset = (events: QualityEventRow[]): DataQualityDataset => ({
  matches: [
    {
      id: "m1",
      kickoff_at: "2026-01-01T18:00:00Z",
      opponent_name: "Rival",
      competition_name: "League",
      status: "completed",
    },
  ],
  events,
});

describe("data quality audit", () => {
  it("computes percentages and treats an empty denominator as unknown", () => {
    expect(pct(1, 4)).toBe(25);
    expect(pct(0, 0)).toBeNull();
  });

  it("counts missing fields only where the event family needs them", () => {
    const audit = buildDataQualityAudit(
      dataset([
        ev({ id: "1", event_type: "shot", outcome: "on_target", x_start: null, y_start: null }),
        ev({ id: "2", event_type: "note", player_id: null, x_start: null, y_start: null }),
      ]),
    );
    expect(audit.completeness.missingLocation).toBe(1);
    expect(audit.completeness.missingPlayer).toBe(0);
    expect(audit.dataset.events).toBe(2);
    expect(audit.dataset.matchesWithEvents).toBe(1);
  });

  it("flags a result value the taxonomy does not define", () => {
    const audit = buildDataQualityAudit(
      dataset([ev({ id: "1", event_type: "pass", outcome: "banana" })]),
    );
    expect(audit.completeness.invalidValues).toBe(1);
    expect(audit.findings.some((f) => f.id === "invalid")).toBe(true);
  });

  it("marks a pass family unreliable when no failures were ever tagged", () => {
    const rows = Array.from({ length: 12 }, (_, i) =>
      ev({ id: `p${i}`, event_type: "pass", outcome: "successful" }),
    );
    const pass = buildOutcomeRows(rows).find((f) => f.family === "pass")!;
    expect(pass.attempts).toBe(12);
    expect(pass.unsuccessful).toBe(0);
    expect(pass.reliability).toBe("unreliable");
  });

  it("counts a goal as the result of a shot, not a second shot", () => {
    const shots = buildShotAudit([
      ev({ id: "s1", event_type: "shot", outcome: "on_target", minute: 20, second: 1 }),
      ev({ id: "g1", event_type: "goal", outcome: "goal", minute: 20, second: 5 }),
      ev({ id: "s2", event_type: "shot", outcome: "off_target", minute: 40, second: 0 }),
    ]);
    expect(shots.totalShotRows).toBe(3);
    expect(shots.resolvedAttempts).toBe(2);
    expect(shots.duplicateRows).toBe(1);
    expect(shots.doubleCountingPrevented).toBe(true);
  });

  it("reports untagged shot results without guessing them", () => {
    const shots = buildShotAudit([
      ev({ id: "s1", event_type: "shot", outcome: null }),
      ev({ id: "s2", event_type: "shot", outcome: "on_target" }),
    ]);
    expect(shots.withoutOutcome).toBe(1);
  });

  it("grades the dataset critical when a critical finding exists", () => {
    const audit = buildDataQualityAudit(
      dataset([
        ...Array.from({ length: 12 }, (_, i) =>
          ev({ id: `p${i}`, event_type: "pass", outcome: "successful" }),
        ),
      ]),
    );
    expect(audit.reliability).toBe("critical");
    expect(audit.notTrusted.length).toBeGreaterThan(0);
  });

  it("never mutates the input dataset", () => {
    const events = [ev({ id: "1", event_type: "shot", outcome: "goal" })];
    const snapshot = JSON.stringify(events);
    buildDataQualityAudit(dataset(events));
    expect(JSON.stringify(events)).toBe(snapshot);
  });
});
