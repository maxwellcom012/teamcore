// Stage B — isolated tests for the candidate chronology engine.
// The engine is experimental and never imported by application code; these
// tests do not touch legacy tests, frozen values, or the Stage A fixture.
import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  buildMatchChronology,
  buildPeriodChronology,
  inputFingerprint,
  type CandidateEventInput,
  type ChronologyMetadata,
} from "../validation/chronology/candidate-chronology";

const M = "match-1";
const ALIGNED: ChronologyMetadata = { videoSourcesAligned: true, clockBasisKnown: true };
const UNCERTIFIED: ChronologyMetadata = { videoSourcesAligned: false, clockBasisKnown: false };

/** Singleton (order-claiming) groups in proven order — the v1 `orderedEventIds` content. */
function singles(a: ReturnType<typeof buildPeriodChronology>): string[] {
  return a.orderGroups.filter((g) => g.orderClaim).flatMap((g) => g.eventIds);
}

let counter = 0;
function ev(partial: Partial<CandidateEventInput> & { id?: string }): CandidateEventInput {
  counter += 1;
  return {
    id: partial.id ?? `e${counter}`,
    match_id: M,
    period: "first_half",
    minute: null,
    second: null,
    clock_ms: null,
    video_start_ms: null,
    video_source_id: null,
    ...partial,
  };
}

/** Every input event is accounted for exactly once across the artifact's ledgers. */
function expectComplete(
  artifact: ReturnType<typeof buildPeriodChronology>,
  input: readonly CandidateEventInput[],
) {
  const placed = [
    ...artifact.orderGroups.flatMap((g) => g.eventIds),
    ...artifact.unresolvedEvents,
  ];
  const uniqueInput = new Set(input.map((e) => e.id));
  expect(new Set(placed).size).toBe(placed.length); // no event twice
  expect(new Set(placed)).toEqual(uniqueInput); // every unique event once
  expect(artifact.completeness.complete).toBe(true);
  expect(artifact.completeness.inputCount).toBe(input.length);
  expect(artifact.completeness.accountedCount).toBe(input.length);
  expect(artifact.experimental).toBe(true);
  expect(artifact.authoritative).toBe(false);
}

describe("candidate chronology — time-basis selection", () => {
  it("selects video when all events have valid timing on certified aligned sources", () => {
    const events = [
      ev({ id: "b", video_start_ms: 5000, video_source_id: "v1" }),
      ev({ id: "a", video_start_ms: 1000, video_source_id: "v1" }),
      ev({ id: "c", video_start_ms: 3000, video_source_id: "v2" }),
    ];
    const a = buildPeriodChronology(M, "first_half", events, ALIGNED);
    expect(a.basis).toBe("video");
    expect(singles(a)).toEqual(["a", "c", "b"]);
    expect(a.status).toBe("complete");
    expectComplete(a, events);
  });

  it("rejects video when source alignment is not certified, falls back to clock", () => {
    const events = [
      ev({ id: "a", video_start_ms: 1000, video_source_id: "v1", clock_ms: 200 }),
      ev({ id: "b", video_start_ms: 500, video_source_id: "v1", clock_ms: 100 }),
    ];
    const a = buildPeriodChronology(M, "first_half", events, {
      videoSourcesAligned: false,
      clockBasisKnown: true,
    });
    expect(a.basis).toBe("clock");
    expect(singles(a)).toEqual(["b", "a"]); // clock order, not video order
    expectComplete(a, events);
  });

  it("rejects video when any event lacks a source id or valid video time", () => {
    const events = [
      ev({ id: "a", video_start_ms: 1000, video_source_id: "v1", clock_ms: 100 }),
      ev({ id: "b", video_start_ms: 2000, clock_ms: 200 }), // no source id
      ev({ id: "c", clock_ms: 300 }), // no video time at all
    ];
    const a = buildPeriodChronology(M, "first_half", events, ALIGNED);
    expect(a.basis).toBe("clock");
    expectComplete(a, events);
  });

  it("rejects clock when its basis is not certified, falls back to coarse", () => {
    const events = [
      ev({ id: "a", clock_ms: 5000, minute: 10, second: 30 }),
      ev({ id: "b", clock_ms: 1000, minute: 10, second: 10 }),
    ];
    const a = buildPeriodChronology(M, "first_half", events, {
      videoSourcesAligned: false,
      clockBasisKnown: false,
    });
    expect(a.basis).toBe("coarse");
    expect(singles(a)).toEqual(["b", "a"]);
    expectComplete(a, events);
  });

  it("marks chronology unresolved when no basis is fully valid", () => {
    const events = [
      ev({ id: "a", minute: 10, second: 30 }),
      ev({ id: "b", minute: 11 }), // missing second
    ];
    const a = buildPeriodChronology(M, "first_half", events, UNCERTIFIED);
    expect(a.basis).toBe("unresolved");
    expect(a.status).toBe("unresolved");
    expect(singles(a)).toEqual([]);
    expect(a.unresolvedEvents).toEqual(["a", "b"]);
    expectComplete(a, events);
  });
});

describe("candidate chronology — invalid and missing timing evidence", () => {
  it("records non-finite and negative values as invalid and excludes them from basis validity", () => {
    const events = [
      ev({ id: "a", video_start_ms: Number.NaN, video_source_id: "v1", minute: 1, second: 1 }),
      ev({ id: "b", video_start_ms: -5, video_source_id: "v1", minute: 1, second: 2 }),
      ev({ id: "c", clock_ms: Number.POSITIVE_INFINITY, minute: 1, second: 3 }),
    ];
    const a = buildPeriodChronology(M, "first_half", events, ALIGNED);
    expect(a.basis).toBe("coarse");
    expect(a.invalidTiming.map((i) => `${i.eventId}:${i.field}`).sort()).toEqual([
      "a:video_start_ms",
      "b:video_start_ms",
      "c:clock_ms",
    ]);
    expectComplete(a, events);
  });

  it("records out-of-range seconds as invalid", () => {
    const events = [ev({ id: "a", minute: 5, second: 99 }), ev({ id: "b", minute: 5, second: 10 })];
    const a = buildPeriodChronology(M, "first_half", events, UNCERTIFIED);
    expect(a.basis).toBe("unresolved");
    expect(a.invalidTiming).toEqual([
      { eventId: "a", field: "second", reason: "non-finite or outside 0–59" },
    ]);
    expectComplete(a, events);
  });
});

describe("candidate chronology — material ties", () => {
  it("marks equal video timestamps as an unresolved tie, never an order claim", () => {
    const events = [
      ev({ id: "x", video_start_ms: 1000, video_source_id: "v1" }),
      ev({ id: "y", video_start_ms: 1000, video_source_id: "v1" }),
      ev({ id: "z", video_start_ms: 2000, video_source_id: "v1" }),
    ];
    const a = buildPeriodChronology(M, "first_half", events, ALIGNED);
    expect(a.basis).toBe("video");
    expect(a.status).toBe("complete_with_unresolved");
    expect(singles(a)).toEqual(["z"]);
    expect(a.unresolvedTies).toHaveLength(1);
    expect(a.unresolvedTies[0]!.eventIds).toEqual(["x", "y"]); // id-sorted serialization only
    expect(a.unresolvedTies[0]!.reason).toMatch(/tie not resolved/);
    expectComplete(a, events);
  });

  it("marks equal coarse minute/second as an unresolved tie", () => {
    const events = [
      ev({ id: "x", minute: 12, second: 5 }),
      ev({ id: "y", minute: 12, second: 5 }),
    ];
    const a = buildPeriodChronology(M, "first_half", events, UNCERTIFIED);
    expect(a.basis).toBe("coarse");
    expect(a.unresolvedTies[0]!.eventIds).toEqual(["x", "y"]);
    expectComplete(a, events);
  });
});

describe("candidate chronology — determinism, duplicates, periods", () => {
  it("is invariant under input permutation", () => {
    const events = [
      ev({ id: "a", clock_ms: 300, minute: 3, second: 0 }),
      ev({ id: "b", clock_ms: 100, minute: 1, second: 0 }),
      ev({ id: "c", clock_ms: 200, minute: 2, second: 0 }),
      ev({ id: "d", clock_ms: 200, minute: 2, second: 0 }),
    ];
    const forward = buildPeriodChronology(M, "first_half", events, ALIGNED);
    const reversed = buildPeriodChronology(M, "first_half", [...events].reverse(), ALIGNED);
    expect(reversed).toEqual(forward);
  });

  it("records duplicate ids explicitly and accounts for the event once", () => {
    const events = [
      ev({ id: "a", minute: 1, second: 1 }),
      ev({ id: "a", minute: 1, second: 1 }), // duplicate row
      ev({ id: "b", minute: 1, second: 2 }),
    ];
    const a = buildPeriodChronology(M, "first_half", events, UNCERTIFIED);
    expect(a.duplicateIds).toEqual(["a"]);
    expect(singles(a)).toEqual(["a", "b"]);
    expectComplete(a, events);
  });

  it("produces one artifact per period in canonical period order", () => {
    const events = [
      ev({ id: "s1", period: "second_half", minute: 50, second: 0 }),
      ev({ id: "f1", period: "first_half", minute: 10, second: 0 }),
      ev({ id: "f2", period: "first_half", minute: 20, second: 0 }),
    ];
    const artifacts = buildMatchChronology(M, events, UNCERTIFIED);
    expect(artifacts.map((a) => a.period)).toEqual(["first_half", "second_half"]);
    expect(singles(artifacts[0]!)).toEqual(["f1", "f2"]);
  });

  it("never orders events with an unknown period, even with valid timing", () => {
    const events = [
      ev({ id: "u1", period: "warmup", minute: 1, second: 1 }),
      ev({ id: "u2", period: "", minute: 1, second: 2 }),
    ];
    const artifacts = buildMatchChronology(M, events, ALIGNED);
    expect(artifacts).toHaveLength(1);
    expect(artifacts[0]!.period).toBe("unknown");
    expect(artifacts[0]!.basis).toBe("unresolved");
    expect(singles(artifacts[0]!)).toEqual([]);
    expect(artifacts[0]!.unresolvedEvents).toEqual(["u1", "u2"]);
  });
});

describe("candidate chronology — input revision fingerprints", () => {
  const base = [
    ev({ id: "a", minute: 1, second: 1 }),
    ev({ id: "b", minute: 1, second: 2 }),
  ];

  it("same input revision produces the same fingerprint and artifact", () => {
    const f1 = inputFingerprint(base, UNCERTIFIED);
    const f2 = inputFingerprint([...base].reverse(), UNCERTIFIED);
    expect(f1).toBe(f2);
    expect(buildPeriodChronology(M, "first_half", base, UNCERTIFIED)).toEqual(
      buildPeriodChronology(M, "first_half", base, UNCERTIFIED),
    );
  });

  it("a changed input revision invalidates the previous artifact fingerprint", () => {
    const f1 = inputFingerprint(base, UNCERTIFIED);
    const changed = base.map((e) => (e.id === "a" ? { ...e, second: 5 } : e));
    expect(inputFingerprint(changed, UNCERTIFIED)).not.toBe(f1);
    const added = [...base, ev({ id: "c", minute: 1, second: 3 })];
    expect(inputFingerprint(added, UNCERTIFIED)).not.toBe(f1);
    expect(inputFingerprint(base, ALIGNED)).not.toBe(f1); // metadata is part of the revision
  });
});

describe("candidate chronology — forbidden evidence", () => {
  it("ignores tagged_at, created_at, player identity and event type entirely", () => {
    const clean = [
      ev({ id: "a", minute: 1, second: 1 }),
      ev({ id: "b", minute: 1, second: 2 }),
    ];
    const decorated = clean.map((e, i) => ({
      ...e,
      tagged_at: i === 0 ? "2026-01-01T00:00:02Z" : "2026-01-01T00:00:01Z", // reversed on purpose
      created_at: i === 0 ? "2026-01-01T00:00:02Z" : "2026-01-01T00:00:01Z",
      player_id: `player-${i}`,
      event_type: i === 0 ? "pass" : "turnover_lost",
    }));
    const a = buildPeriodChronology(M, "first_half", clean, UNCERTIFIED);
    const b = buildPeriodChronology(
      M,
      "first_half",
      decorated as unknown as CandidateEventInput[],
      UNCERTIFIED,
    );
    expect(b).toEqual(a); // forbidden fields cannot change the artifact
  });
});

describe("candidate chronology — systematic completeness and determinism", () => {
  // Seeded PRNG (mulberry32) — systematic randomized checks without fast-check.
  function rng(seed: number) {
    let s = seed;
    return () => {
      s |= 0;
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it("every input event is accounted for exactly once across 300 randomized scenarios", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rand = rng(seed);
      const n = 1 + Math.floor(rand() * 40);
      const events: CandidateEventInput[] = [];
      for (let i = 0; i < n; i++) {
        const r = rand();
        events.push(
          ev({
            id: `e${i}`,
            period: rand() < 0.8 ? "first_half" : "second_half",
            video_start_ms: r < 0.4 ? Math.floor(rand() * 5) * 1000 : null, // frequent ties
            video_source_id: r < 0.4 ? (rand() < 0.5 ? "v1" : "v2") : null,
            clock_ms: r >= 0.4 && r < 0.7 ? Math.floor(rand() * 5) * 1000 : null,
            minute: rand() < 0.85 ? Math.floor(rand() * 3) : null,
            second: rand() < 0.85 ? Math.floor(rand() * 4) * 10 : null,
          }),
        );
      }
      const meta: ChronologyMetadata = {
        videoSourcesAligned: rand() < 0.5,
        clockBasisKnown: rand() < 0.5,
      };
      for (const artifact of buildMatchChronology(M, events, meta)) {
        const scoped = events.filter((e) =>
          artifact.period === "unknown"
            ? !["pre_match", "first_half", "half_time", "second_half", "extra_time_first", "extra_time_second", "penalties", "full_time"].includes(e.period)
            : e.period === artifact.period,
        );
        expectComplete(artifact, scoped);
      }
      // Determinism under permutation for the whole match.
      const shuffled = [...events].sort(() => rand() - 0.5);
      expect(buildMatchChronology(M, shuffled, meta)).toEqual(buildMatchChronology(M, events, meta));
    }
  });
});

describe("candidate chronology — isolation guard", () => {
  it("no production code imports the candidate engine", () => {
    const hits = execSync(
      'rg -l "validation/chronology" src/lib src/components src/routes src/hooks 2>/dev/null || true',
      { encoding: "utf8" },
    ).trim();
    expect(hits).toBe("");
  });
});
