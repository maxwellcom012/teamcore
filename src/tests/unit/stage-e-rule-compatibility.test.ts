// Stage E — synthetic football-rule compatibility (EXPERIMENTAL candidate only).
// Synthetic fixtures only. No real or frozen match data is read here.
// Expected values are derived by hand from the legacy source rules (see
// docs/audits/event-ordering-stage-e-rule-compatibility.md), never by calling
// the function under test.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import {
  checkIntegrity,
  evaluateMatch,
  periodScopedRecoveries,
  periodScopedShotAttempts,
  runLegacy,
  runLegacyPinned,
  withinAlignmentTolerance,
  type SyntheticEvent,
} from "@/tests/validation/chronology/legacy-rule-evaluator";
import { resolveRecoveries } from "@/lib/matches/action-taxonomy";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";

const M = "m1";
let n = 0;
const ev = (
  id: string,
  sec: number,
  event_type: string,
  extra: Partial<SyntheticEvent> = {},
): SyntheticEvent => ({
  id,
  match_id: M,
  period: "first_half",
  minute: Math.floor(sec / 60),
  second: sec % 60,
  event_type,
  side: "own",
  player_id: `p${++n}`,
  ...extra,
});
const ok = { outcome: "successful" };
const bad = { outcome: "unsuccessful" };
const opp = { side: "opponent" };

// F1: fully ordered. Loss A [e1,e2] → interception regain → loss B [e3,e4,e5] → conceded goal.
const F1 = (): SyntheticEvent[] => [
  ev("e1", 1, "pass", ok),
  ev("e2", 2, "pass", bad),
  ev("e3", 3, "interception"),
  ev("e4", 4, "pass", ok),
  ev("e5", 5, "turnover_lost"),
  ev("e6", 6, "pass", { ...ok, ...opp }),
  ev("e7", 7, "conceded_goal", opp),
];

describe("Stage E — unambiguous-order equivalence (rule by rule)", () => {
  it("reproduces hand-derived legacy outputs on F1", () => {
    const r = evaluateMatch(M, F1());
    expect(r.refused).toBeNull();
    expect(r.ordersEvaluated).toBe(1);
    expect(r.metrics.lost.value).toBe(2); // unsuccessful_action + turnover_lost
    expect(r.metrics.recovered.value).toBe(1); // e3 regain follows loss A
    expect(r.metrics.conceded.value).toBe(1); // e7 follows loss B before own touch
    expect(r.metrics.attackingTransitions.value).toBe(1); // B starts with interception
    expect(r.metrics.nextSequenceRegains.value).toBe(1); // A → B regain; B → none
    expect(r.metrics.quickRegains.value).toBe(1); // index distance e2→e3 = 1 ≤ 5
    expect(r.recoveryRate.value).toBe(0.5);
    expect(r.sequencesEstablished).toBe(true);
    expect(r.defensiveRowsEstablished).toBe(true);
  });

  it("candidate equals the natural (unpinned) legacy pipeline exactly on F1", () => {
    const f = F1();
    const legacy = runLegacy(M, f);
    const pinned = runLegacyPinned(M, f);
    expect(pinned).toEqual(legacy);
    expect(legacy.sequences.map((s) => [s.ids, s.startReason, s.endReason])).toEqual([
      [["e1", "e2"], "unknown", "unsuccessful_action"],
      [["e3", "e4", "e5"], "interception", "turnover_lost"],
    ]);
    expect(legacy.defensiveRows.map((d) => [d.endEventId, d.outcome])).toEqual([
      ["e2", "ball_recovered"],
      ["e5", "goal_conceded"],
    ]);
  });

  it("corner_conceded and foul_committed end a possession as a canonical loss", () => {
    const r = evaluateMatch(M, [
      ev("a1", 1, "pass", ok),
      ev("a2", 2, "corner_conceded"),
      ev("a3", 10, "pass", ok),
      ev("a4", 11, "foul_committed"),
    ]);
    expect(r.metrics.lost.value).toBe(2);
  });

  it("an own restart inside a possession is restart_by_us, not a loss", () => {
    const out = runLegacy(M, [ev("r1", 1, "pass", ok), ev("r2", 2, "throw_in"), ev("r3", 3, "pass", ok)]);
    expect(out.sequences.map((s) => s.endReason)).toEqual(["restart_by_us", "period_end"]);
    expect(out.lost).toBe(0);
  });

  it("a save starts possession only when an own on-ball action follows", () => {
    const followed = runLegacy(M, [ev("s1", 1, "save", ok), ev("s2", 2, "pass", ok)]);
    expect(followed.sequences[0]!.startReason).toBe("save");
    const alone = runLegacy(M, [ev("s1", 1, "save", ok), ev("s2", 2, "clearance")]);
    expect(alone.sequences).toHaveLength(0);
  });

  it("duels, clearances and blocks never change possession (non-boundary)", () => {
    const out = runLegacy(M, [ev("d1", 1, "pass", ok), ev("d2", 2, "duel", ok), ev("d3", 3, "clearance"), ev("d4", 4, "turnover_lost")]);
    expect(out.sequences).toHaveLength(1);
    expect(out.sequences[0]!.ids).toEqual(["d1", "d2", "d3", "d4"]);
  });
});

describe("Stage E — quick-regain five-event window", () => {
  const build = (oppEvents: number) => {
    const rows = [ev("q1", 1, "pass", ok), ev("q2", 2, "turnover_lost")];
    for (let i = 0; i < oppEvents; i++) rows.push(ev(`o${i}`, 3 + i, "pass", { ...ok, ...opp }));
    rows.push(ev("q3", 3 + oppEvents, "interception"));
    return rows;
  };
  it("distance 5 counts as quick (≤5)", () => {
    expect(evaluateMatch(M, build(4)).metrics.quickRegains.value).toBe(1);
  });
  it("distance 6 does not count", () => {
    const r = evaluateMatch(M, build(5));
    expect(r.metrics.quickRegains.value).toBe(0);
    expect(r.metrics.nextSequenceRegains.value).toBe(1);
  });
});

describe("Stage E — ties inside the scan window", () => {
  // e2 and e3 tied at 0:02. Order [e2,e3] = F1 (recovered 1). Order [e3,e2]:
  // e3 opens ambiguous regain sequence, e2 ends it (loss), e4 is an own
  // on-ball touch that closes the follow-up window → recovered 0.
  const tied = () => F1().map((e) => (e.id === "e3" ? { ...e, second: 2 } : e));
  it("enumerates both orders and separates established from unresolved", () => {
    const r = evaluateMatch(M, tied());
    expect(r.ordersEvaluated).toBe(2);
    expect(r.metrics.lost).toMatchObject({ status: "established", value: 2 });
    expect(r.metrics.recovered).toEqual({
      status: "unresolved",
      value: null,
      range: { kind: "exact", min: 0, max: 1 },
      reason: "order_dependent",
    });
    expect(r.recoveryRate.range).toEqual({ kind: "exact", min: 0, max: 0.5 });
    expect(r.eventStatus.e1).toBe("order_dependent");
    expect(r.eventStatus.e7).toBe("established");
    expect(r.sequencesEstablished).toBe(false);
  });

  it("brute force: each admissible order matches its own pinned legacy run", () => {
    const rows = tied();
    const byId = new Map(rows.map((e) => [e.id, e]));
    const orders = [
      ["e1", "e2", "e3", "e4", "e5", "e6", "e7"],
      ["e1", "e3", "e2", "e4", "e5", "e6", "e7"],
    ];
    const recovered = orders.map((o) => runLegacyPinned(M, o.map((id) => byId.get(id)!)).recovered).sort();
    expect(recovered).toEqual([0, 1]);
  });

  it("is invariant to id relabelling and input shuffling", () => {
    const base = evaluateMatch(M, tied());
    const relabel = (id: string) => `zz-${id.split("").reverse().join("")}`;
    const shuffled = [...tied()].reverse().map((e) => ({ ...e, id: relabel(e.id) }));
    const other = evaluateMatch(M, shuffled);
    expect(other.metrics).toEqual(base.metrics);
    expect(other.recoveryRate).toEqual(base.recoveryRate);
    for (const [id, s] of Object.entries(base.eventStatus)) expect(other.eventStatus[relabel(id)]).toBe(s);
  });
});

describe("Stage E — caps and overflow", () => {
  const triple = (prefix: string, sec: number) =>
    [0, 1, 2].map((i) => ev(`${prefix}${i}`, sec, "pass", ok));
  it("refuses with no numbers when the product exceeds the cap", () => {
    const r = evaluateMatch(M, [...triple("a", 1), ...triple("b", 2)], { maxGroupSize: 6, maxSegmentCombinations: 35 });
    expect(r.refused).toBe("cap_exceeded");
    expect(r.ordersEvaluated).toBe(0);
    for (const m of Object.values(r.metrics)) expect(m).toEqual({ status: "unresolved", value: null, range: { kind: "unavailable" }, reason: "cap_exceeded" });
    expect(Object.values(r.eventStatus).every((s) => s === "not_evaluated")).toBe(true);
  });
  it("enumerates exactly at the cap (3!·3! = 36)", () => {
    const r = evaluateMatch(M, [...triple("a", 1), ...triple("b", 2)], { maxGroupSize: 6, maxSegmentCombinations: 36 });
    expect(r.ordersEvaluated).toBe(36);
  });
  it("refuses a 7-member group under the default caps", () => {
    const rows = Array.from({ length: 7 }, (_, i) => ev(`g${i}`, 1, "pass", ok));
    expect(evaluateMatch(M, rows).refused).toBe("cap_exceeded");
  });
  it("refuses an unknown period and uncertified video/clock timing", () => {
    expect(evaluateMatch(M, [ev("u1", 1, "pass", { ...ok, period: "mystery" })]).refused).toBe("unresolved_period");
    expect(evaluateMatch(M, [ev("c1", 1, "pass", { ...ok, clock_ms: 1000 })]).refused).toBe("timing_basis_refused");
  });
});

describe("Stage E — period-scoped pairing", () => {
  const shot = (id: string, period: string, sec: number, type: string, extra: Partial<SyntheticEvent> = {}) =>
    ({ ...ev(id, sec, type, extra), period, player_id: "striker" });
  it("shot–goal pairing never crosses a period (legacy pairs across)", () => {
    const rows = [shot("s1", "first_half", 45 * 60 + 2, "shot", { outcome: "on_target" }), shot("g1", "second_half", 45 * 60 + 5, "goal")];
    expect(resolveShotAttempts(rows as never)).toHaveLength(1); // legacy: folded
    expect(periodScopedShotAttempts(rows)).toHaveLength(2); // candidate: not paired
    const same = rows.map((r) => ({ ...r, period: "first_half" }));
    expect(periodScopedShotAttempts(same)).toHaveLength(1); // within a period: legacy behavior kept
  });
  it("recovery de-duplication never crosses a period, including extra time", () => {
    const rows = [
      { ...ev("t1", 90 * 60 + 58, "tackle", ok), period: "second_half", player_id: "cb" },
      { ...ev("w1", 90 * 60 + 59, "turnover_won"), period: "extra_time_first", player_id: "cb" },
    ];
    expect(resolveRecoveries(rows as never)).toHaveLength(1);
    expect(periodScopedRecoveries(rows)).toHaveLength(2);
  });
  it("a sequence never spans halftime or extra time", () => {
    const out = runLegacy(M, [ev("h1", 2700, "pass", ok), { ...ev("h2", 2700, "pass", ok), period: "second_half" }]);
    expect(out.sequences.map((s) => s.ids)).toEqual([["h1"], ["h2"]]);
  });
  it("penalty-shootout events keep legacy behavior (no new rule invented)", () => {
    const rows = [{ ...ev("p1", 7200, "penalty", { outcome: "goal" }), period: "penalties" }];
    const r = evaluateMatch(M, rows);
    expect(r.metrics.lost.value).toBe(runLegacy(M, rows).lost);
  });
});

describe("Stage E — match-wide duplicate identity", () => {
  it("exact duplicate rows are accounted, not double counted", () => {
    const f = F1();
    const rows = [...f, f[1]!];
    const r = evaluateMatch(M, rows);
    expect(r.integrity.accounting).toEqual({ kept: 7, duplicates: 1, conflicting: 0, complete: true });
    expect(r.metrics.lost.value).toBe(2);
  });
  it("identity is match-wide: the same id in another half is a conflict", () => {
    const f = F1();
    const rows = [...f, { ...f[1]!, period: "second_half" }];
    const r = evaluateMatch(M, rows);
    expect(r.refused).toBe("integrity_conflict");
    expect(r.integrity.conflicts).toEqual([{ eventId: "e2", rows: 2, reason: "same id, differing content" }]);
    expect(r.integrity.accounting).toEqual({ kept: 6, duplicates: 0, conflicting: 2, complete: true });
  });
  it("distinct ids with identical content are never merged", () => {
    const a = ev("x1", 1, "pass", { ...ok, player_id: "p" });
    const { report } = checkIntegrity([a, { ...a, id: "x2" }]);
    expect(report.uniqueEvents).toBe(2);
  });
});

describe("Stage E — timing-certification design helper (synthetic)", () => {
  const PROPOSED_UNAPPROVED_TOLERANCE_MS = 500; // illustrative only, not approved
  it("boundary below / at / above", () => {
    expect(withinAlignmentTolerance(499, PROPOSED_UNAPPROVED_TOLERANCE_MS)).toBe(true);
    expect(withinAlignmentTolerance(500, PROPOSED_UNAPPROVED_TOLERANCE_MS)).toBe(true);
    expect(withinAlignmentTolerance(501, PROPOSED_UNAPPROVED_TOLERANCE_MS)).toBe(false);
    expect(() => withinAlignmentTolerance(1, Number.NaN)).toThrow();
  });
});

describe("Stage E — isolation", () => {
  it("evaluator does not read fixtures and no app code imports it", () => {
    const src = readFileSync("src/tests/validation/chronology/legacy-rule-evaluator.ts", "utf8");
    expect(src).not.toMatch(/fixtures|readFileSync|gunzip|supabase/);
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((f) =>
        f.isDirectory() ? walk(`${d}/${f.name}`) : [`${d}/${f.name}`],
      );
    const app = walk("src").filter((f) => !f.startsWith("src/tests/") && /\.(ts|tsx)$/.test(f));
    for (const f of app) expect(readFileSync(f, "utf8")).not.toMatch(/tests\/validation/);
  });
});
