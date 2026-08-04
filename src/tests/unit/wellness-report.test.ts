import { describe, expect, it } from "vitest";
import {
  bandForScore,
  buildWellnessReport,
  formatSeriesDate,
  resolveReportRange,
  type WellnessReportData,
} from "@/lib/wellness-report.shared";

function makeData(overrides?: Partial<WellnessReportData>): WellnessReportData {
  return {
    mode: "daily",
    range: resolveReportRange("daily", "2026-08-04"),
    thresholds: { green: 75, amber: 50 },
    questions: [
      { id: "q1", label: "Sleep quality", scale_min: 1, scale_max: 5 },
      { id: "q2", label: "Fatigue", scale_min: 1, scale_max: 5 },
    ],
    players: [
      { player_id: "p1", full_name: "Ali", jersey_number: 10, primary_position: "CM" },
      { player_id: "p2", full_name: "Omar", jersey_number: 4, primary_position: "CB" },
      { player_id: "p3", full_name: "Zed", jersey_number: null, primary_position: null },
    ],
    submissions: [
      {
        id: "s1",
        player_id: "p1",
        submission_date: "2026-08-04",
        score: 80,
        answers: [
          { question_id: "q1", value: 4 },
          { question_id: "q2", value: 3 },
        ],
      },
      {
        id: "s2",
        player_id: "p2",
        submission_date: "2026-08-04",
        score: 40,
        answers: [
          { question_id: "q1", value: 2 },
          { question_id: "q2", value: 2 },
        ],
      },
    ],
    ...overrides,
  };
}

describe("resolveReportRange", () => {
  it("daily: from = to = date", () => {
    const r = resolveReportRange("daily", "2026-08-04");
    expect(r.from).toBe("2026-08-04");
    expect(r.to).toBe("2026-08-04");
    expect(r.span).toBe("4 August 2026");
  });

  it("weekly: resolves to Monday–Sunday around the date", () => {
    // 2026-08-04 is a Tuesday
    const r = resolveReportRange("weekly", "2026-08-04");
    expect(r.from).toBe("2026-08-03");
    expect(r.to).toBe("2026-08-09");
    expect(r.span).toBe("3 – 9 August 2026");
  });

  it("weekly: a Monday or Sunday date lands in the same week", () => {
    expect(resolveReportRange("weekly", "2026-08-03").from).toBe("2026-08-03");
    expect(resolveReportRange("weekly", "2026-08-09").to).toBe("2026-08-09");
  });

  it("weekly: spans across months", () => {
    // 2026-07-31 is a Friday
    const r = resolveReportRange("weekly", "2026-07-31");
    expect(r.from).toBe("2026-07-27");
    expect(r.to).toBe("2026-08-02");
    expect(r.span).toBe("27 July – 2 August 2026");
  });

  it("monthly: first to last day of month", () => {
    const r = resolveReportRange("monthly", "2026-08-04");
    expect(r.from).toBe("2026-08-01");
    expect(r.to).toBe("2026-08-31");
    expect(r.span).toBe("August 2026");
  });

  it("monthly: February in non-leap and leap years", () => {
    expect(resolveReportRange("monthly", "2026-02-10").to).toBe("2026-02-28");
    expect(resolveReportRange("monthly", "2024-02-10").to).toBe("2024-02-29");
  });
});

describe("bandForScore", () => {
  const t = { green: 75, amber: 50 };
  it("maps scores to bands", () => {
    expect(bandForScore(80, t)).toBe("green");
    expect(bandForScore(75, t)).toBe("green");
    expect(bandForScore(60, t)).toBe("amber");
    expect(bandForScore(50, t)).toBe("amber");
    expect(bandForScore(49.9, t)).toBe("red");
    expect(bandForScore(null, t)).toBeNull();
  });
});

describe("buildWellnessReport — daily", () => {
  const vm = buildWellnessReport(makeData());

  it("orders players by jersey number, nulls last", () => {
    expect(vm.player_rows.map((r) => r.player_id)).toEqual(["p2", "p1", "p3"]);
  });

  it("uses actual answers and scores for the day", () => {
    const ali = vm.player_rows.find((r) => r.player_id === "p1")!;
    expect(ali.score).toBe(80);
    expect(ali.band).toBe("green");
    expect(ali.question_values.q1).toBe(4);
    expect(ali.question_values.q2).toBe(3);
  });

  it("marks players without a submission as missing (nulls)", () => {
    const zed = vm.player_rows.find((r) => r.player_id === "p3")!;
    expect(zed.score).toBeNull();
    expect(zed.band).toBeNull();
    expect(zed.submissions_count).toBe(0);
    expect(zed.question_values.q1).toBeNull();
  });

  it("computes summary metrics", () => {
    expect(vm.summary.players).toBe(3);
    expect(vm.summary.submissions).toBe(2);
    expect(vm.summary.missing).toBe(1);
    expect(vm.summary.avg_score).toBe(60);
    expect(vm.summary.green).toBe(1);
    expect(vm.summary.amber).toBe(0);
    expect(vm.summary.red).toBe(1);
  });

  it("computes question averages across submissions", () => {
    expect(vm.question_averages[0]).toMatchObject({ label: "Sleep quality", average: 3 });
    expect(vm.question_averages[1]).toMatchObject({ label: "Fatigue", average: 2.5 });
  });

  it("has no daily series in daily mode", () => {
    expect(vm.daily_series).toEqual([]);
  });
});

describe("buildWellnessReport — weekly", () => {
  const vm = buildWellnessReport(
    makeData({
      mode: "weekly",
      range: resolveReportRange("weekly", "2026-08-04"),
      submissions: [
        {
          id: "s1",
          player_id: "p1",
          submission_date: "2026-08-03",
          score: 80,
          answers: [{ question_id: "q1", value: 4 }],
        },
        {
          id: "s2",
          player_id: "p1",
          submission_date: "2026-08-05",
          score: 60,
          answers: [{ question_id: "q1", value: 2 }],
        },
        {
          id: "s3",
          player_id: "p2",
          submission_date: "2026-08-05",
          score: 50,
          answers: [{ question_id: "q1", value: 3 }],
        },
      ],
    }),
  );

  it("averages player scores and answers over the range", () => {
    const ali = vm.player_rows.find((r) => r.player_id === "p1")!;
    expect(ali.submissions_count).toBe(2);
    expect(ali.score).toBe(70);
    expect(ali.question_values.q1).toBe(3);
    expect(ali.band).toBe("amber");
  });

  it("bands players by their average score", () => {
    expect(vm.summary.green).toBe(0);
    expect(vm.summary.amber).toBe(2); // 70 and 50
    expect(vm.summary.red).toBe(0);
    expect(vm.summary.missing).toBeNull();
  });

  it("builds a daily series sorted by date", () => {
    expect(vm.daily_series).toEqual([
      { date: "2026-08-03", submissions: 1, avg_score: 80 },
      { date: "2026-08-05", submissions: 2, avg_score: 55 },
    ]);
  });

  it("averages the team score across all submissions", () => {
    expect(vm.summary.avg_score).toBe(63.3);
  });
});

describe("formatSeriesDate", () => {
  it("formats with weekday", () => {
    expect(formatSeriesDate("2026-08-03")).toBe("Mon 3 Aug");
  });
});
