// Offline sensitivity experiment only. Mock is scoped to this test process;
// no production source, input fields, cache contract or baselines are changed.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { hypothesisOrder, failedAction, FOLLOW_UP_TYPES, evaluatePair } from "../validation/ordering-evidence";
import type { SequenceInputEvent } from "@/lib/sequences/sequence-types";

const state = vi.hoisted(() => ({ mode: "baseline" as "baseline" | "identity" | "all", traces: [] as { before: string[]; after: string[] }[] }));
vi.mock("@/lib/sequences/sequence-ordering", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/sequences/sequence-ordering")>();
  return { ...actual, orderSequenceEvents: (rows: readonly SequenceInputEvent[]) => {
    const canonical = actual.orderSequenceEvents(rows);
    if (state.mode === "baseline") return canonical;
    const after = hypothesisOrder(canonical, state.mode === "all");
    state.traces.push({ before: canonical.map(e => e.id), after: after.map(e => e.id) });
    return after;
  } };
});
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { analyseTeamTransitions } from "@/lib/team-transitions";
import { analyseDefensivePossessionLoss } from "@/lib/team-defending";
import { computeAnalystLoss } from "@/lib/ai-analyst/possession-loss";
import type { TeamSequenceDataset } from "@/lib/team-sequences.functions";

const bytes = readFileSync(new URL("../fixtures/stage1-1-baseline.json.gz", import.meta.url));
const ds = JSON.parse(gunzipSync(bytes).toString()) as TeamSequenceDataset;
const fingerprint = createHash("sha256").update(bytes).digest("hex");
function evidenceEvent(e: TeamSequenceDataset["events"][number]): SequenceInputEvent {
  // Fixture periods are validated by the frozen-baseline tests; retain the
  // recorded period, never substitute a different half for missing values.
  if (!e.period) throw new Error(`Missing fixture period on ${e.id}`);
  return { ...e, period: e.period as SequenceInputEvent["period"], event_type: e.event_type ?? undefined };
}
const count = (rows: readonly { event_type?: string | null }[]) => {
  const result: Record<string, number> = {}; for (const e of rows) { const k = e.event_type ?? "unknown"; result[k] = (result[k] ?? 0) + 1; } return result;
};
function measure(input: TeamSequenceDataset, reorderTimeline = false) {
  const b = buildSequenceDataset(input);
  const sequences = b.sequences;
  let events = input.events;
  if (reorderTimeline && state.mode !== "baseline") {
    const byId = new Map(events.map(e => [e.id, e]));
    events = state.traces.flatMap(trace => trace.after.map(id => byId.get(id)).filter((e): e is typeof events[number] => Boolean(e)));
  }
  const t = analyseTeamTransitions(sequences, events, input.matches.length);
  const loss = analyseDefensivePossessionLoss(t.defensive.rows);
  return { sequences, transitions: t, summary: {
    losses: loss.total, recoveries: t.defensive.recovered, recoveryRate: t.defensive.recoveryRate,
    attackingTransitions: t.attacking.rows.length, concededLinked: t.defensive.conceded,
    outcomes: t.defensive.byOutcome, lossReasons: t.defensive.byLossReason,
    sequences: sequences.length, singleEventSequences: sequences.filter(s => s.event_count === 1).length,
    sequenceEvents: sequences.reduce((sum, s) => sum + s.event_count, 0),
    meanEvents: sequences.length ? sequences.reduce((sum, s) => sum + s.event_count, 0) / sequences.length : 0,
    finalThirdSequences: sequences.filter(s => s.metrics.finalThirdEntry).length,
    boxEntrySequences: sequences.filter(s => s.metrics.boxEntry).length,
    shotSequences: sequences.filter(s => s.metrics.shots > 0).length,
    rawTags: count(input.events),
  } };
}
describe("frozen dataset isolated ordering impact", () => {
  it("preserves locked baselines, measures both hypotheses, and exports evidence", () => {
    const original = JSON.stringify(ds);
    state.mode = "baseline";
    const baseline = measure(ds);
    expect(baseline.summary.losses).toBe(1916);
    expect(computeAnalystLoss(ds, ds.matches.map(m => m.id)).possessionsLost).toBe(1916);
    const output: Record<string, unknown> = { fingerprint, baseline: baseline.summary, matches: [], modes: {} };
    const matchRows: unknown[] = [];
    const examples: unknown[] = [];
    const boundaries: unknown[] = [];
    const modes: Record<string, unknown> = {};
    for (const mode of ["identity", "all"] as const) {
      state.mode = mode; state.traces = [];
      const after = measure(ds);
      const traces = [...state.traces];
      const oldSignatures = new Set(baseline.sequences.map(s => `${s.start_event_id}|${s.end_event_id}|${s.end_reason}|${s.event_ids.join(",")}`));
      const newSignatures = new Set(after.sequences.map(s => `${s.start_event_id}|${s.end_event_id}|${s.end_reason}|${s.event_ids.join(",")}`));
      const changedBefore = baseline.sequences.filter(s => !newSignatures.has(`${s.start_event_id}|${s.end_event_id}|${s.end_reason}|${s.event_ids.join(",")}`));
      const changedAfter = after.sequences.filter(s => !oldSignatures.has(`${s.start_event_id}|${s.end_event_id}|${s.end_reason}|${s.event_ids.join(",")}`));
      const ai = computeAnalystLoss(ds, ds.matches.map(m => m.id));
      expect(ai.possessionsLost).toBe(after.summary.losses);
      expect(ai.recoveries).toBe(after.summary.recoveries);
      expect(ai.turnoverTags).toBe(531);
      expect(after.summary.rawTags).toEqual(baseline.summary.rawTags);
      state.traces = [];
      const timelineVariant = measure(ds, true);
      modes[mode] = { ...after.summary, changedBefore: changedBefore.length, changedAfter: changedAfter.length, synchronizedTimelineRecoveries: timelineVariant.summary.recoveries, synchronizedTimelineLosses: timelineVariant.summary.losses, synchronizedTimelineOutcomes: timelineVariant.summary.outcomes };
      boundaries.push({ mode, before: changedBefore.map(s => ({ match: s.match_id, period: s.period, start: s.start_event_id, end: s.end_event_id, reason: s.end_reason, events: s.event_ids })), after: changedAfter.map(s => ({ match: s.match_id, period: s.period, start: s.start_event_id, end: s.end_event_id, reason: s.end_reason, events: s.event_ids })) });
      const byId = new Map(ds.events.map(e => [e.id, e]));
      for (const trace of traces) {
        const oldIndex = new Map(trace.before.map((id, i) => [id, i])); const newIndex = new Map(trace.after.map((id, i) => [id, i]));
        const rows = trace.before.map(id => byId.get(id)).filter((e): e is typeof ds.events[number] => Boolean(e));
        for (const a of rows.filter(e => failedAction(evidenceEvent(e)))) for (const tag of rows.filter(e => FOLLOW_UP_TYPES.has(e.event_type ?? ""))) {
          if (a.period !== tag.period || a.minute !== tag.minute || a.second !== tag.second) continue;
          const ai0 = oldIndex.get(a.id) ?? 0, ti0 = oldIndex.get(tag.id) ?? 0, ai1 = newIndex.get(a.id) ?? 0, ti1 = newIndex.get(tag.id) ?? 0;
          if (Math.sign(ai0-ti0) === Math.sign(ai1-ti1)) continue;
          const m = ds.matches.find(m => m.id === a.match_id);
          examples.push({ mode, match: m?.opponent_name, matchId: a.match_id, period: a.period, minute: a.minute, second: a.second, action: a, tag, currentOrder: [tag.id, a.id], proposedOrder: [a.id, tag.id], evidence: evaluatePair(evidenceEvent(a), evidenceEvent(tag)), reason: "Forced same-second action-before-tag hypothesis; NOT a verified incident", footage: "not_verified" });
        }
      }
      for (const m of ds.matches) {
        const subset = { ...ds, matches: [m], events: ds.events.filter(e => e.match_id === m.id) };
        state.mode = "baseline"; const b = measure(subset);
        state.mode = mode; const a = measure(subset);
        matchRows.push({ mode, id: m.id, name: m.opponent_name, events: subset.events.length, baseline: b.summary, hypothetical: a.summary });
      }
    }
    state.mode = "baseline";
    const reversed = measure({ ...ds, events: [...ds.events].reverse() });
    output.baselineReversedInput = reversed.summary;
    output.matches = matchRows; output.modes = modes; output.changedPairs = examples; output.boundaries = boundaries;
    expect(JSON.stringify(ds)).toBe(original);
    expect(createHash("sha256").update(readFileSync(new URL("../fixtures/stage1-1-baseline.json.gz", import.meta.url))).digest("hex")).toBe(fingerprint);
    mkdirSync("/tmp/ordering-validation", { recursive: true });
    writeFileSync("/tmp/ordering-validation/impact.json", JSON.stringify(output, null, 2));
    console.log(JSON.stringify({ baseline: baseline.summary, modes, changedPairs: examples.length, fingerprint }));
    state.mode = "baseline";
  });
});