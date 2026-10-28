// Stage A — Legacy Compatibility Lock (approved 2026-10-28, Stage A only).
//
// Characterization tests that freeze the EXISTING legacy behavior of the
// sequence pipeline on the frozen 18-match fixture (stage1-1-baseline.json.gz,
// 13,262 events). Nothing here changes production code, expected values, or
// data; these tests only fail if legacy behavior drifts.
//
// Frozen per match:
//   input       — digest of fixture event IDs in stored (input) order
//   ordered     — digest of event IDs after the legacy sorter (projection)
//   sequences   — digest of sequence boundaries + full event membership
//   transitions — digest of defensive transition rows (loss reason, recovery
//                 attribution, outcome) per sequence
//   lost/recovered/tags/events — exact downstream scalars
//
// Digests are SHA-256 (first 16 hex chars) over the canonical strings
// described in fingerprintMatch(). They were captured from current legacy
// behavior on 2026-10-28 and cross-checked against the locked baselines
// (1,916 lost / 531 raw tags; MOFA 122 / 6).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { orderSequenceEvents } from "@/lib/sequences/sequence-ordering";
import type { SequenceInputEvent } from "@/lib/sequences/sequence-types";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import { analyseDefensivePossessionLoss } from "@/lib/team-defending";
import { computeAnalystLoss } from "@/lib/ai-analyst/possession-loss";
import { DEFAULT_INCLUSION, resolveInclusion } from "@/lib/ai-analyst/match-inclusion";
import type { TeamSequenceDataset } from "@/lib/team-sequences.functions";

const ds = JSON.parse(
  gunzipSync(readFileSync(new URL("../fixtures/stage1-1-baseline.json.gz", import.meta.url))).toString(),
) as TeamSequenceDataset;

const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

interface MatchFingerprint {
  events: number;
  input: string;
  ordered: string;
  seqCount: number;
  sequences: string;
  defRows: number;
  transitions: string;
  lost: number;
  recovered: number;
  tags: number;
}

// Frozen 2026-10-28 from the legacy pipeline on the frozen fixture.
const FROZEN: Record<string, MatchFingerprint> = {
  "59a523cd-1f2c-4f6d-8e0b-ba6d7c8f44de": { events: 693, input: "d8fd7e2365eb305b", ordered: "bba42172c9ce88ea", seqCount: 195, sequences: "329423f7726ee5c1", defRows: 127, transitions: "66a64c3315dd5770", lost: 127, recovered: 22, tags: 60 },
  "c0d78dfa-9187-4cd9-a74d-16717baf9a6a": { events: 838, input: "b95d73ceb8ec8770", ordered: "8d12728c346f04d9", seqCount: 273, sequences: "eb7389506da1ab1a", defRows: 153, transitions: "a670b742e65cbf57", lost: 153, recovered: 26, tags: 71 },
  "8125f994-a73e-4135-aaa2-1ffcd89ceaa0": { events: 604, input: "0b149607708a30c0", ordered: "d79f073324e7f0d4", seqCount: 147, sequences: "db235ef76d0b2d60", defRows: 61, transitions: "50e79a8e5d0087c4", lost: 61, recovered: 5, tags: 15 },
  "f18581ab-4c46-42a2-b6f6-318cb67e83ef": { events: 406, input: "96577ce309fb0093", ordered: "93c966a8ea68db62", seqCount: 126, sequences: "817cd223b4a7246c", defRows: 62, transitions: "7997c2eb43d373f3", lost: 62, recovered: 10, tags: 14 },
  "56b45be7-ebf3-44f3-9339-21f7407f5df7": { events: 586, input: "b925e87d1e345d32", ordered: "78130c2e3305801f", seqCount: 126, sequences: "003258f5f0710725", defRows: 79, transitions: "03e3d6e783e5e4ae", lost: 79, recovered: 24, tags: 41 },
  "beabcd2b-0f8e-4b86-a05d-909668804871": { events: 1052, input: "d19bcef619403d8a", ordered: "c83981250f751e8c", seqCount: 244, sequences: "3827e9f2189063be", defRows: 147, transitions: "2b69a73888b9b6a0", lost: 147, recovered: 43, tags: 20 },
  "927bbef4-957c-437a-b79e-40b8e890514b": { events: 823, input: "dd95333843d3b76d", ordered: "f289e97b0af7f998", seqCount: 242, sequences: "fdd72f0cd8c19c2d", defRows: 122, transitions: "4f02cb3e3d9726b2", lost: 122, recovered: 36, tags: 6 },
  "c2873243-2ac0-4dc8-baba-dedc71e703e6": { events: 774, input: "a2f80d8722afff2d", ordered: "18560d6a1d27e445", seqCount: 216, sequences: "4a48658548fabec6", defRows: 133, transitions: "36a2a67368ee3678", lost: 133, recovered: 59, tags: 13 },
  "4775691e-9daf-43dd-9583-2d7ab14ef5ba": { events: 914, input: "047e566561240a31", ordered: "31a62b361d3fd77f", seqCount: 185, sequences: "cd3c1dd3f7dd7536", defRows: 103, transitions: "e2ee0034ae3dae98", lost: 103, recovered: 30, tags: 8 },
  "834584c7-0772-4803-92b3-08fce234eddd": { events: 591, input: "0df83a1e76de5007", ordered: "f5113c400d81fdc4", seqCount: 124, sequences: "136b7adfacb7a322", defRows: 70, transitions: "146f63855588db36", lost: 70, recovered: 23, tags: 24 },
  "3d96de1b-4537-4ef1-b5d0-0140d5e09063": { events: 611, input: "d167549640906f63", ordered: "3c0145c543bc829d", seqCount: 130, sequences: "43e5112957934017", defRows: 58, transitions: "d981cec12ef9ee29", lost: 58, recovered: 2, tags: 10 },
  "65934359-d609-4d69-8c55-84e4cfba07fa": { events: 793, input: "2c380b8497abb09f", ordered: "2902a18302d08358", seqCount: 232, sequences: "c953e61c30b742d2", defRows: 137, transitions: "9670a09a29c435a5", lost: 137, recovered: 15, tags: 58 },
  "655c28e7-e207-4042-8b09-8f5dade8f2a5": { events: 738, input: "4b39839443447318", ordered: "a2a54152db25f14b", seqCount: 181, sequences: "03539b20acc88dad", defRows: 88, transitions: "b88ef8619fb90cb2", lost: 88, recovered: 11, tags: 35 },
  "744509f6-72f6-451f-b397-a81ec535ff08": { events: 812, input: "71f4632287d27e02", ordered: "6fdee003cedfdb0a", seqCount: 234, sequences: "f4735b2b038ad488", defRows: 135, transitions: "6806926f89e04990", lost: 135, recovered: 16, tags: 42 },
  "8f4bb725-7fb6-4997-b4bd-69bfe08f40af": { events: 738, input: "f5e54afa71af67c9", ordered: "363ff38421ea0a0e", seqCount: 229, sequences: "c738ea0e0743e290", defRows: 140, transitions: "90c8aef3e2f598b3", lost: 140, recovered: 14, tags: 52 },
  "29ac3c2d-8a10-40da-be7f-aef03190cb71": { events: 581, input: "aa0181171faf314e", ordered: "c1fd386f21b4cf7e", seqCount: 190, sequences: "3df5dfc7ee7fdce6", defRows: 98, transitions: "1d98fde39b7fa63e", lost: 98, recovered: 15, tags: 42 },
  "173fc178-6416-4368-95c3-b9b4c2ad5cc3": { events: 730, input: "26e865d5516eed9a", ordered: "5003d5b874527b35", seqCount: 174, sequences: "8dc92d75c30f06b3", defRows: 96, transitions: "900f7348760e91a2", lost: 96, recovered: 30, tags: 9 },
  "0471e000-2a2d-4d4d-b14d-c9f28ae62ef1": { events: 978, input: "6620445c8724daf1", ordered: "7a58b0e42ab20584", seqCount: 212, sequences: "59f8792d2d491a98", defRows: 107, transitions: "38181b1d08ce969e", lost: 107, recovered: 30, tags: 11 },
};

function fingerprintMatch(matchId: string): MatchFingerprint {
  const built = buildSequenceDataset(ds as never);
  const raw = ds.events.filter((e) => e.match_id === matchId);
  const ordered = orderSequenceEvents(raw as unknown as SequenceInputEvent[]);
  const matchSequences = built.sequences.filter((s) => s.match_id === matchId);
  const seqText = [...matchSequences]
    .sort((a, b) => a.index - b.index)
    .map(
      (s) =>
        `${s.index}|${s.start_event_id}|${s.end_event_id}|${s.start_reason}|${s.end_reason}|${s.event_ids.join(",")}`,
    )
    .join("\n");
  const t = analyseTeamTransitions(matchSequences, raw as unknown as TransitionEvent[], 1);
  const rows = t.defensive.rows;
  const loss = analyseDefensivePossessionLoss(rows);
  const trText = rows
    .map((r) => `${r.sequenceId}|${r.lossReason}|${r.recovered}|${r.outcome}`)
    .join("\n");
  return {
    events: raw.length,
    input: sha(raw.map((e) => e.id).join("\n")),
    ordered: sha(ordered.map((e) => e.id).join("\n")),
    seqCount: matchSequences.length,
    sequences: sha(seqText),
    defRows: rows.length,
    transitions: sha(trText),
    lost: loss.total,
    recovered: rows.filter((r) => r.recovered).length,
    tags: raw.filter((e) => e.event_type === "turnover_lost").length,
  };
}

describe("Stage A — legacy compatibility lock", () => {
  it("fixture is the frozen 18-match set", () => {
    expect(ds.matches).toHaveLength(18);
    expect(ds.events).toHaveLength(13262);
    expect(Object.keys(FROZEN).sort()).toEqual(ds.matches.map((m) => m.id).sort());
  });

  for (const [matchId, expected] of Object.entries(FROZEN)) {
    it(`legacy behavior frozen for match ${matchId.slice(0, 8)}`, () => {
      expect(fingerprintMatch(matchId)).toEqual(expected);
    });
  }

  it("per-match scalars sum to the locked baselines", () => {
    const all = Object.values(FROZEN);
    expect(all.reduce((n, f) => n + f.lost, 0)).toBe(1916);
    expect(all.reduce((n, f) => n + f.tags, 0)).toBe(531);
    expect(all.reduce((n, f) => n + f.events, 0)).toBe(13262);
    // Recomputed, not just summed from the table:
    const recomputed = Object.keys(FROZEN).map(fingerprintMatch);
    expect(recomputed.reduce((n, f) => n + f.lost, 0)).toBe(1916);
    expect(recomputed.reduce((n, f) => n + f.tags, 0)).toBe(531);
  });

  it("aggregate selections still hit the locked baselines via the parity path", () => {
    const WHITE = "59a523cd-1f2c-4f6d-8e0b-ba6d7c8f44de";
    const BLACK = "29ac3c2d-8a10-40da-be7f-aef03190cb71";
    const MOFA = "927bbef4-957c-437a-b79e-40b8e890514b";
    const all = resolveInclusion(ds.matches, DEFAULT_INCLUSION).included;
    expect(computeAnalystLoss(ds, all).possessionsLost).toBe(1916);
    expect(computeAnalystLoss(ds, all).turnoverTags).toBe(531);
    const league = resolveInclusion(ds.matches, { ...DEFAULT_INCLUSION, includeFriendlies: false }).included;
    expect(computeAnalystLoss(ds, league).possessionsLost).toBe(236);
    expect(computeAnalystLoss(ds, league).turnoverTags).toBe(21);
    const manual = resolveInclusion(ds.matches, { ...DEFAULT_INCLUSION, manualExcluded: [WHITE, BLACK] }).included;
    expect(computeAnalystLoss(ds, manual).possessionsLost).toBe(1691);
    expect(computeAnalystLoss(ds, manual).turnoverTags).toBe(429);
    expect(computeAnalystLoss(ds, [MOFA]).possessionsLost).toBe(122);
    expect(computeAnalystLoss(ds, [MOFA]).turnoverTags).toBe(6);
  });

  it("missing processing-version metadata resolves to the legacy path", () => {
    // The fixture (a faithful projection of match_event_snapshots) carries no
    // processing/ordering version field, and the legacy sorter has no version
    // branch — absence of version metadata cannot change behavior.
    for (const e of ds.events) {
      const keys = Object.keys(e as object);
      expect(keys.some((k) => /version/i.test(k))).toBe(false);
    }
    const sorterSource = readFileSync(
      new URL("../../lib/sequences/sequence-ordering.ts", import.meta.url),
      "utf8",
    );
    expect(/version/i.test(sorterSource)).toBe(false);
  });

  it("compatibility tests never import the experimental ordering implementation", () => {
    const files = [
      "../../tests/unit/legacy-compatibility-lock.test.ts",
      "../../tests/unit/ai-analyst-parity.test.ts",
    ];
    // Built by concatenation so the guard's own source stays clean.
    const forbidden = [
      "ordering" + "-evidence",
      "hypothesis" + "Order",
      "evaluate" + "Pair",
      "tests/" + "validation",
    ];
    for (const f of files) {
      const source = readFileSync(new URL(f, import.meta.url), "utf8");
      for (const needle of forbidden) expect(source.includes(needle)).toBe(false);
    }
  });
});
