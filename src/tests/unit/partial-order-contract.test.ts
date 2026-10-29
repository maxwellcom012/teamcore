// Stage C — partial-order contract: 17 acceptance criteria (SYNTHETIC FIXTURES ONLY).
// No real or frozen match data is loaded anywhere in this file.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import {
  buildMatchChronology,
  buildPeriodChronology,
  CHRONOLOGY_CONTRACT_VERSION,
  type CandidateEventInput,
  type ChronologyMetadata,
} from "../validation/chronology/candidate-chronology";
import { iterateTotalOrder, openGroups, TieGroup } from "../validation/chronology/tie-group";
import {
  analyzePeriod,
  combineCounts,
  DEFAULT_OPTIONS,
  type PeriodAnalysis,
  type Team,
} from "../validation/chronology/partial-order-analysis";
import { conclusions, mapAnalysisIds, serializeCanonical } from "../validation/chronology/serialize";

const M = "synthetic-match";
const META: ChronologyMetadata = { videoSourcesAligned: false, clockBasisKnown: false };
const W = DEFAULT_OPTIONS.quickWindow;

// ---------- synthetic fixture helpers ----------
/** groups[i] = ids sharing timestamp i (coarse basis). Team: 'u…' = us, otherwise opponent. */
function fixture(groups: string[][], period = "first_half") {
  const events: CandidateEventInput[] = [];
  groups.forEach((g, i) =>
    g.forEach((id) =>
      events.push({ id, match_id: M, period, minute: Math.floor(i / 60), second: i % 60 }),
    ),
  );
  const teams = new Map<string, Team>(events.map((e) => [e.id, e.id.startsWith("u") ? "us" : "opp"]));
  return { events, teams };
}
function run(groups: string[][], opts = {}) {
  const { events, teams } = fixture(groups);
  const artifact = buildPeriodChronology(M, "first_half", events, META);
  return { artifact, teams, events, a: analyzePeriod(artifact, teams, opts) };
}
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
function randomGroups(rand: () => number, maxProduct = 3000): string[][] {
  for (;;) {
    const n = 3 + Math.floor(rand() * 6);
    let k = 0;
    const groups: string[][] = [];
    for (let i = 0; i < n; i++) {
      const size = rand() < 0.55 ? 1 : 2 + Math.floor(rand() * 2);
      groups.push(Array.from({ length: size }, () => `${rand() < 0.5 ? "u" : "o"}${k++}`));
    }
    if (groups.reduce((p, g) => p * fact(g.length), 1) <= maxProduct) return groups;
  }
}

// ---------- independent brute force (whole-period total orders) ----------
function perms(xs: string[]): string[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}
function brute(groups: string[][]) {
  let orders: string[][] = [[]];
  for (const g of groups) orders = orders.flatMap((o) => perms(g).map((p) => [...o, ...p]));
  return orders.map((order) => {
    let team: Team | null = null;
    let since: number | null = null;
    const losses = new Set<string>();
    const recs = new Set<string>();
    const quick = new Set<string>();
    for (const id of order) {
      const t: Team = id.startsWith("u") ? "us" : "opp";
      if (team === "us" && t === "opp") {
        losses.add(id);
        since = 0;
      } else if (team === "opp" && t === "us") {
        recs.add(id);
        if (since !== null) quick.add(id);
        since = null;
      } else if (since !== null) since = since + 1 >= W ? null : since + 1;
      team = t;
    }
    return { losses, recs, quick };
  });
}
const inAll = (sets: Set<string>[]) => [...sets[0]!].filter((id) => sets.every((s) => s.has(id)));

beforeEach(() => {
  TieGroup.enumeratedOrders = 0;
});

// =====================================================================
describe("AC-1/AC-2 legacy preservation and isolation", () => {
  it("AC-2: no application module imports candidate code", () => {
    const hits = execSync('rg -l "tests/validation" src --glob "!src/tests/**" || true', {
      encoding: "utf8",
    }).trim();
    expect(hits).toBe("");
  });
  it("AC-2: candidate modules have no database, cache, network or report access", () => {
    for (const f of ["candidate-chronology", "tie-group", "partial-order-analysis", "serialize"]) {
      const src = readFileSync(`src/tests/validation/chronology/${f}.ts`, "utf8");
      expect(src).not.toMatch(/supabase|integrations\/|fetch\(|localStorage|jspdf|match-report|snapshot/i);
    }
  });
  it("contract version is 2 and the flat orderedEventIds field is gone", () => {
    const { artifact } = run([["u1"], ["o1", "u2"]]);
    expect(artifact.contractVersion).toBe(2);
    expect(CHRONOLOGY_CONTRACT_VERSION).toBe(2);
    expect("orderedEventIds" in artifact).toBe(false);
  });
});

describe("AC-3 serialization determinism", () => {
  it("identical input set in any order ⇒ byte-identical artifact and fingerprint", () => {
    const rand = rng(7);
    for (let s = 0; s < 30; s++) {
      const { events } = fixture(randomGroups(rand));
      const a = JSON.stringify(buildPeriodChronology(M, "first_half", events, META));
      const b = JSON.stringify(buildPeriodChronology(M, "first_half", shuffle(events, rand), META));
      expect(b).toBe(a);
    }
  });
  it("multi-member groups carry orderClaim:false; singletons orderClaim:true", () => {
    const { artifact } = run([["u1"], ["o1", "u2"], ["o2"]]);
    expect(artifact.orderGroups.map((g) => [g.eventIds.length, g.orderClaim, g.material])).toEqual([
      [1, true, false],
      [2, false, true],
      [1, true, false],
    ]);
  });
});

describe("AC-4 ID relabeling invariance", () => {
  it("≥50 random bijections (incl. order-reversing) leave every conclusion unchanged", () => {
    const rand = rng(11);
    let checks = 0;
    for (let s = 0; s < 10; s++) {
      const groups = randomGroups(rand);
      const base = run(groups).a;
      const all = groups.flat();
      for (let r = 0; r < 6; r++) {
        // r = 0: reverse lexical order; otherwise random names. Team is carried over.
        const names = new Map<string, string>();
        all.forEach((id, i) => {
          const team = id.startsWith("u") ? "u" : "o";
          const key = r === 0 ? String(9999 - i).padStart(4, "0") : Math.floor(rand() * 1e9).toString(36) + i;
          names.set(id, `${team}${key}`);
        });
        const inverse = new Map([...names].map(([k, v]) => [v, k]));
        const relabeled = run(groups.map((g) => g.map((id) => names.get(id)!))).a;
        expect(conclusions(mapAnalysisIds(relabeled, (id) => inverse.get(id)!))).toBe(conclusions(base));
        checks++;
      }
    }
    expect(checks).toBeGreaterThanOrEqual(50);
  });
});

describe("AC-5 input permutation invariance", () => {
  it("≥50 random input shuffles leave every conclusion unchanged", () => {
    const rand = rng(13);
    let checks = 0;
    for (let s = 0; s < 10; s++) {
      const { events, teams } = fixture(randomGroups(rand));
      const base = serializeCanonical(analyzePeriod(buildPeriodChronology(M, "first_half", events, META), teams));
      for (let r = 0; r < 5; r++) {
        const sh = shuffle(events, rand);
        const t2 = new Map(shuffle([...teams], rand));
        expect(serializeCanonical(analyzePeriod(buildPeriodChronology(M, "first_half", sh, META), t2))).toBe(base);
        checks++;
      }
    }
    expect(checks).toBeGreaterThanOrEqual(50);
  });
});

describe("AC-6 no positional inference inside tie groups", () => {
  it("analysis receives opaque handles without indexed access", () => {
    const { artifact } = run([["u1"], ["o1", "u2"]]);
    const g = openGroups(artifact)[1]!;
    // @ts-expect-error — TieGroup has no indexed access ("first member" is not expressible)
    void g[0];
    // @ts-expect-error — TieGroup exposes no eventIds array
    void g.eventIds;
    expect(g.members()).toBeInstanceOf(Set);
  });
  it("permuting stored member arrays changes no conclusion", () => {
    const rand = rng(17);
    for (let s = 0; s < 20; s++) {
      const { artifact, teams, a } = run(randomGroups(rand));
      const tampered = structuredClone(artifact);
      for (const g of tampered.orderGroups) g.eventIds = shuffle(g.eventIds, rand).reverse();
      expect(serializeCanonical(analyzePeriod(tampered, teams))).toBe(serializeCanonical(a));
    }
  });
  it("iterateTotalOrder refuses material ties and unresolved periods", () => {
    expect(() => iterateTotalOrder(run([["u1"], ["o1", "u2"]]).artifact)).toThrow(/material tie/);
    expect(iterateTotalOrder(run([["u1"], ["o1"]]).artifact)).toEqual(["u1", "o1"]);
    const unresolved = buildPeriodChronology(M, "first_half", [{ id: "x", match_id: M, period: "first_half" }], META);
    expect(() => iterateTotalOrder(unresolved)).toThrow(/unresolved/);
  });
});

describe("AC-7 no stable-ID tie-break", () => {
  it("static check: analysis modules contain no id ordering, comparison or sorting", () => {
    for (const f of ["tie-group", "partial-order-analysis"]) {
      const code = readFileSync(`src/tests/validation/chronology/${f}.ts`, "utf8")
        .split("\n")
        .filter((l) => !l.trim().startsWith("//"))
        .join("\n");
      expect(code).not.toMatch(/\.sort\(|\.toSorted\(|localeCompare|\bids?\s*[<>]=?\s*\w|\w\.id\s*[<>]/);
    }
  });
  it("when ID order disagrees with a possible true order, the result is unresolved, not the ID answer", () => {
    // IDs sort "o1" < "u2"; under ID order u-side never recovers. True order is unknown.
    const { a } = run([["u0"], ["o1", "u2"], ["o3"]]);
    expect(a.recoveries.unresolved.map((u) => u.ref)).toContain("u2");
    expect(a.boundaries["u2"]).toBe("unresolved");
    expect(a.losses.range).toEqual({ kind: "exact", min: 1, max: 2 });
  });
});

describe("AC-8 exact range coverage (brute force)", () => {
  it("min/max equal whole-period brute force; established equals the all-orders intersection", () => {
    const rand = rng(19);
    for (let s = 0; s < 60; s++) {
      const groups = randomGroups(rand);
      const { a } = run(groups);
      const bf = brute(groups);
      for (const [metric, pick] of [
        ["losses", (o: ReturnType<typeof brute>[number]) => o.losses],
        ["recoveries", (o: ReturnType<typeof brute>[number]) => o.recs],
        ["quickRecoveries", (o: ReturnType<typeof brute>[number]) => o.quick],
      ] as const) {
        const m = a[metric];
        const sizes = bf.map((o) => pick(o).size);
        expect(m.range).toEqual({ kind: "exact", min: Math.min(...sizes), max: Math.max(...sizes) });
        expect(m.established).toBe(inAll(bf.map(pick)).length);
        expect((m.range as { min: number }).min).toBeGreaterThanOrEqual(m.established);
      }
    }
  });
});

describe("AC-9 unavailable range", () => {
  it("any unevaluated segment ⇒ kind:'unavailable' with no numeric fields", () => {
    const { a } = run([["u1"], ["o1", "u2", "o3", "u4", "o5", "u6", "o7"]]);
    for (const m of [a.losses, a.recoveries, a.quickRecoveries]) {
      expect(m.range.kind).toBe("unavailable");
      expect("min" in m.range || "max" in m.range).toBe(false);
    }
    expect("min" in a.quickRecoveryRate.range).toBe(false);
  });
  it("unresolved period ⇒ unavailable, no figures", () => {
    const art = buildPeriodChronology(M, "first_half", [{ id: "u1", match_id: M, period: "first_half" }], META);
    const a = analyzePeriod(art, new Map([["u1", "us"]]));
    expect(a.losses.range).toEqual({ kind: "unavailable", reason: "unresolved_period" });
    expect(a.losses.status).toBe("unresolved");
  });
});

describe("AC-10 non-additive metrics", () => {
  it("rate range equals brute force over jointly enumerated orders", () => {
    const rand = rng(23);
    let compared = 0;
    for (let s = 0; s < 80; s++) {
      const groups = randomGroups(rand);
      const { a } = run(groups);
      const bf = brute(groups);
      const hasZero = bf.some((o) => o.losses.size === 0);
      if (hasZero) {
        expect(a.quickRecoveryRate.range.kind).toBe("unavailable");
        expect(a.quickRecoveryRate.value).toBeNull();
        continue;
      }
      const vals = bf.map((o) => o.quick.size / o.losses.size);
      expect(a.quickRecoveryRate.range).toEqual({ kind: "exact", min: Math.min(...vals), max: Math.max(...vals) });
      compared++;
    }
    expect(compared).toBeGreaterThan(10);
  });
  it("denominator zero in some orders ⇒ unavailable, never a point estimate", () => {
    const { a } = run([["u1", "o1"]]);
    expect(a.quickRecoveryRate.range).toEqual({ kind: "unavailable", reason: "denominator_zero_in_some_orders" });
    expect(a.quickRecoveryRate.value).toBeNull();
  });
  it("only additive counts can be combined; any unavailable part ⇒ unavailable total", () => {
    const ok = run([["u1"], ["o1"]]).a.losses;
    const bad = run([["u1"], ["o1", "u2", "o3", "u4", "o5", "u6", "o7"]]).a.losses;
    expect(combineCounts([ok, ok], "two").range).toEqual({ kind: "exact", min: 2, max: 2 });
    const mixed = combineCounts([ok, bad], "mixed");
    expect(mixed.range.kind).toBe("unavailable");
    expect(mixed.established).toBe(ok.established + bad.established);
    expect(mixed.unresolvedItems).toBe(ok.unresolvedItems + bad.unresolvedItems);
  });
});

describe("AC-11 unresolved never zero", () => {
  it("order-dependent and cap-exceeded items are listed with reasons and absent from established", () => {
    const { a } = run([["ua"], ["ub", "oc"], ["od"]]); // design Example 2
    expect(a.losses.established).toBe(1);
    expect(a.losses.unresolved).toEqual([{ ref: "od", reason: "order_dependent" }]);
    expect(a.losses.status).toBe("partial");
    const over = run([["u1"], ["o1", "u2", "o3", "u4", "o5", "u6", "o7"]]).a;
    expect(over.losses.unresolved).toContainEqual({ ref: "segment:1-1", reason: "cap_exceeded" });
    expect(over.losses.unresolvedItems).toBeGreaterThan(0);
    expect(over.losses.status).toBe("unresolved");
  });
});

describe("AC-12 cap overflow", () => {
  it("group of size 7 ⇒ unresolved, unavailable, no point estimate, zero enumeration", () => {
    const { a } = run([["o1", "u2", "o3", "u4", "o5", "u6", "o7"]]);
    expect(TieGroup.enumeratedOrders).toBe(0);
    expect(a.segments).toEqual([
      { firstGroup: 0, lastGroup: 0, product: 5040, status: "cap_exceeded", evaluations: 0, discardedEvaluations: 0, anchoredEnd: false },
    ]);
    expect(a.losses).toMatchObject({ status: "unresolved", established: 0, range: { kind: "unavailable", reason: "cap_exceeded" } });
    expect(a.quickRecoveryRate.value).toBeNull();
  });
  it("segment product > 5,040 ⇒ unavailable; discarded prefix results are not used", () => {
    const { a } = run([["u0"], ["u1", "o1", "u2", "o2", "u3"], ["o3", "u4", "o4", "u5", "o5"]]);
    const over = a.segments.find((s) => s.status === "cap_exceeded")!;
    expect(over.product).toBe(14400);
    expect(over.evaluations).toBe(0);
    expect(over.discardedEvaluations).toBe(120);
    expect(a.losses.range.kind).toBe("unavailable");
    expect(a.losses.established).toBe(0);
  });
});

describe("AC-13 anchor validity", () => {
  it("state-equal anchors split segments; results match brute force", () => {
    const groups = [["u1"], ["o1", "o2"], ["u2"], ["o3"]];
    const { a } = run(groups);
    expect(a.segments.map((s) => [s.firstGroup, s.lastGroup, s.anchoredEnd])).toEqual([
      [0, 0, true],
      [1, 2, true],
      [3, 3, true],
    ]);
    const bf = brute(groups);
    expect(a.losses.established).toBe(inAll(bf.map((o) => o.losses)).length);
  });
  it("a lookback window spanning a candidate anchor merges segments; results match brute force", () => {
    const groups = [["u1"], ["o1", "u2"], ["o2"]];
    const { a } = run(groups);
    expect(a.segments.map((s) => [s.firstGroup, s.lastGroup])).toEqual([
      [0, 0],
      [1, 2],
    ]);
    const sizes = brute(groups).map((o) => o.losses.size);
    expect(a.losses.range).toEqual({ kind: "exact", min: Math.min(...sizes), max: Math.max(...sizes) });
  });
});

describe("AC-14 overflow propagation", () => {
  it("decisions after an overflowing segment stay unresolved to the period end", () => {
    const { a } = run([["u0"], ["o1", "u2", "o3", "u4", "o5", "u6", "o7"], ["u8"], ["o9"]]);
    for (const id of ["u8", "o9"]) {
      expect(a.eventStatus[id]).toEqual({ evaluated: false, reason: "cap_exceeded" });
      expect(a.membership[id]).toEqual({ status: "unresolved" });
      expect(a.boundaries[id]).toBeUndefined();
    }
    expect(a.eventStatus["u0"]).toEqual({ evaluated: true });
  });
});

describe("AC-15/AC-16 exactly-once accounting", () => {
  const rows: CandidateEventInput[] = [
    { id: "u1", match_id: M, period: "first_half", minute: 0, second: 1 },
    { id: "u1", match_id: M, period: "first_half", minute: 0, second: 1 }, // duplicate
    { id: "o1", match_id: M, period: "first_half", minute: 0, second: 2, clock_ms: Number.NaN }, // invalid clock (annotation)
    { id: "u2", match_id: M, period: "first_half", minute: 0, second: 2 },
    { id: "o2", match_id: M, period: "second_half", minute: 46 }, // no second ⇒ period unresolved
    { id: "u3", match_id: M, period: "second_half", minute: 47, second: 0 },
    { id: "x1", match_id: M, period: "warmup", minute: 0, second: 0 }, // unknown period
  ];
  const teams = new Map<string, Team>(rows.map((r) => [r.id, r.id.startsWith("u") ? "us" : "opp"]));

  it("AC-15: every input row is in exactly one category; Σ = input count", () => {
    const arts = buildMatchChronology(M, rows, META);
    const placed = arts.flatMap((a) => [...a.orderGroups.flatMap((g) => g.eventIds), ...a.unresolvedEvents]);
    const dups = arts.flatMap((a) => a.duplicateIds);
    expect(new Set(placed).size).toBe(placed.length);
    expect(new Set(placed)).toEqual(new Set(rows.map((r) => r.id)));
    expect(placed.length + dups.length).toBe(rows.length);
    expect(arts.every((a) => a.completeness.complete)).toBe(true);
    // invalidTiming is an annotation ledger: o1 is annotated AND placed once.
    expect(arts[0]!.invalidTiming.map((i) => i.eventId)).toEqual(["o1"]);
  });

  it("AC-16: accounting is independent of enumeration (cap 0 / default / unlimited)", () => {
    const arts = buildMatchChronology(M, rows, META);
    const before = JSON.stringify(arts);
    for (const opts of [
      { maxGroupSize: 0, maxSegmentProduct: 0 },
      {},
      { maxGroupSize: Infinity, maxSegmentProduct: Infinity },
    ]) {
      for (const art of arts) {
        const a = analyzePeriod(art, teams, opts);
        const unique = art.completeness.accountedCount - art.duplicateIds.length;
        expect(Object.keys(a.eventStatus).length).toBe(unique);
        expect(a.losses.completeness.eventsEvaluated + a.losses.completeness.eventsNotEvaluated).toBe(unique);
      }
    }
    expect(JSON.stringify(arts)).toBe(before); // analysis never mutates accounting
  });
});

describe("AC-17 non-chronology evidence ignored", () => {
  it("recording timestamps, player and event type change neither groups nor conclusions", () => {
    const { events, teams, artifact, a } = run([["u1"], ["o1", "u2"], ["o2"]]);
    const decorated = events.map((e, i) => ({
      ...e,
      tagged_at: `2026-01-01T00:00:${String(59 - i).padStart(2, "0")}Z`,
      created_at: `2026-01-01T00:00:${String(i).padStart(2, "0")}Z`,
      player_id: `p${i}`,
      event_type: i % 2 ? "turnover_lost" : "pass",
    })) as unknown as CandidateEventInput[];
    const art2 = buildPeriodChronology(M, "first_half", decorated, META);
    expect(art2).toEqual(artifact);
    expect(serializeCanonical(analyzePeriod(art2, teams))).toBe(serializeCanonical(a));
  });
});

// =====================================================================
// Synthetic demonstrations: tie before / across / after a boundary.
describe("Demonstrations (design Examples 1–3)", () => {
  const view = (a: PeriodAnalysis) => ({
    losses: [a.losses.established, a.losses.unresolved.map((u) => u.ref), a.losses.range, a.losses.status],
    recoveries: [a.recoveries.established, a.recoveries.unresolved.map((u) => u.ref), a.recoveries.range],
    quick: [a.quickRecoveries.established, a.quickRecoveries.range],
    membership: a.membership,
  });
  it("Example 1 — tie before a boundary: membership and loss established", () => {
    expect(view(run([["ua"], ["ub", "uc"], ["od"]]).a)).toEqual({
      losses: [1, [], { kind: "exact", min: 1, max: 1 }, "complete"],
      recoveries: [0, [], { kind: "exact", min: 0, max: 0 }],
      quick: [0, { kind: "exact", min: 0, max: 0 }],
      membership: {
        ua: { status: "established", start: "ua" },
        ub: { status: "established", start: "ua" },
        uc: { status: "established", start: "ua" },
        od: { status: "established", start: "od" },
      },
    });
  });
  it("Example 2 — tie across a boundary: boundary, side and later loss unresolved", () => {
    const v = view(run([["ua"], ["ub", "oc"], ["od"]]).a);
    expect(v.losses).toEqual([1, ["od"], { kind: "exact", min: 1, max: 2 }, "partial"]);
    expect(v.recoveries).toEqual([0, ["ub"], { kind: "exact", min: 0, max: 1 }]);
    expect(v.membership.ub).toEqual({ status: "unresolved" });
    expect(v.membership.od).toEqual({ status: "unresolved" });
  });
  it("Example 3 — tie after a boundary: loss established, follow-on detail unresolved", () => {
    const v = view(run([["ua"], ["ob"], ["oc", "ud"]]).a);
    expect(v.losses).toEqual([1, ["oc"], { kind: "exact", min: 1, max: 2 }, "partial"]);
    expect(v.recoveries).toEqual([1, [], { kind: "exact", min: 1, max: 1 }]);
    expect(v.membership.ob).toEqual({ status: "established", start: "ob" });
    expect(v.membership.oc).toEqual({ status: "unresolved" });
  });
});
