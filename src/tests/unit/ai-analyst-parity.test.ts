// Stage 1.1 — AI Analyst ↔ Defending parity and locked baselines.
// Fixture: frozen copy (2026-10-23) of the 18 completed, non-deleted matches
// and their 13,262 non-deleted events. No date/competition/venue filters.
// Baselines are valid ONLY for these exact selections.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import { analyseDefensivePossessionLoss } from "@/lib/team-defending";
import { computeAnalystLoss } from "@/lib/ai-analyst/possession-loss";
import { DEFAULT_INCLUSION, resolveInclusion, type InclusionFilter } from "@/lib/ai-analyst/match-inclusion";
import type { TeamSequenceDataset } from "@/lib/team-sequences.functions";

const ds = JSON.parse(
  gunzipSync(readFileSync(new URL("../fixtures/stage1-1-baseline.json.gz", import.meta.url))).toString(),
) as TeamSequenceDataset;

const WHITE = "59a523cd-1f2c-4f6d-8e0b-ba6d7c8f44de";
const BLACK = "29ac3c2d-8a10-40da-be7f-aef03190cb71";
const MOFA = "927bbef4-957c-437a-b79e-40b8e890514b";

// Mirrors computeTeamAnalysis → defending.lossAnalysis exactly.
function defendingReference(ids: readonly string[]) {
  const set = new Set(ids);
  const built = buildSequenceDataset(ds as never);
  const sequences = built.sequences.filter((s) => s.match_id && set.has(s.match_id));
  const raw = ds.events.filter((e) => set.has(e.match_id));
  const t = analyseTeamTransitions(sequences, raw as unknown as TransitionEvent[], set.size);
  return { lost: analyseDefensivePossessionLoss(t.defensive.rows).total, recovered: t.defensive.rows.filter((r) => r.recovered).length };
}

const cases: { name: string; filter?: InclusionFilter; ids?: string[]; matches: number; lost: number; tags: number }[] = [
  { name: "all 18 completed", filter: DEFAULT_INCLUSION, matches: 18, lost: 1681, tags: 531 },
  { name: "league only", filter: { ...DEFAULT_INCLUSION, includeFriendlies: false }, matches: 2, lost: 229, tags: 21 },
  { name: "manual exclude White + Black", filter: { ...DEFAULT_INCLUSION, manualExcluded: [WHITE, BLACK] }, matches: 16, lost: 1505, tags: 429 },
  { name: "MOFA only", ids: [MOFA], matches: 1, lost: 121, tags: 6 },
];

describe("AI Analyst parity with Defending (locked baselines)", () => {
  it("fixture is the frozen 18-match set", () => {
    expect(ds.matches).toHaveLength(18);
    expect(ds.events).toHaveLength(13262);
  });
  for (const c of cases) {
    it(c.name, () => {
      const ids = c.ids ?? resolveInclusion(ds.matches, c.filter!).included;
      expect(ids).toHaveLength(c.matches);
      const a = computeAnalystLoss(ds, ids);
      const d = defendingReference(ids);
      expect(a.possessionsLost).toBe(d.lost);
      expect(a.recoveries).toBe(d.recovered);
      // Raw tags are a separate metric with their own baseline.
      expect(a.turnoverTags).toBe(c.tags);
    });
  }
});

// PENDING DECISION (2026-10-23): the approved baselines (1,681 / 229 / 1,505 /
// 121) reproduce only when events carry tagged_at/created_at. The live read
// set (match_event_snapshots) omits them, so the live Defending page currently
// yields 1,916 / 236 / 1,691 / 122. Not locked until the owner chooses.
describe.skip("locked lost-possession baselines (pending decision)", () => {
  for (const c of cases) {
    it(c.name, () => {
      const ids = c.ids ?? resolveInclusion(ds.matches, c.filter!).included;
      expect(computeAnalystLoss(ds, ids).possessionsLost).toBe(c.lost);
    });
  }
});
