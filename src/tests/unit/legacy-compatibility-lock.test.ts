// Stage A — Legacy Compatibility Lock (discovery pass; expectations not yet frozen).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it } from "vitest";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { orderSequenceEvents } from "@/lib/sequences/sequence-ordering";
import type { SequenceInputEvent } from "@/lib/sequences/sequence-types";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import { analyseDefensivePossessionLoss } from "@/lib/team-defending";
import type { TeamSequenceDataset } from "@/lib/team-sequences.functions";

const ds = JSON.parse(
  gunzipSync(readFileSync(new URL("../fixtures/stage1-1-baseline.json.gz", import.meta.url))).toString(),
) as TeamSequenceDataset;

const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

describe("discovery", () => {
  it("prints actuals", () => {
    const built = buildSequenceDataset(ds as never);
    const out: Record<string, unknown> = {};
    for (const m of ds.matches) {
      const raw = ds.events.filter((e) => e.match_id === m.id);
      const ordered = orderSequenceEvents(raw as unknown as SequenceInputEvent[]);
      const seqs = built.sequences
        .filter((s) => s.match_id === m.id)
        .sort((a, b) => a.index - b.index);
      const seqText = seqs
        .map(
          (s) =>
            `${s.index}|${s.start_event_id}|${s.end_event_id}|${s.start_reason}|${s.end_reason}|${s.event_ids.join(",")}`,
        )
        .join("\n");
      const t = analyseTeamTransitions(
        built.sequences.filter((s) => s.match_id === m.id),
        raw as unknown as TransitionEvent[],
        1,
      );
      const rows = t.defensive.rows;
      const loss = analyseDefensivePossessionLoss(rows);
      const trText = rows
        .map((r) => `${r.sequenceId}|${r.lossReason}|${r.recovered}|${r.outcome}`)
        .join("\n");
      out[m.id] = {
        events: raw.length,
        input: sha(raw.map((e) => e.id).join("\n")),
        ordered: sha(ordered.map((e) => e.id).join("\n")),
        seqCount: seqs.length,
        sequences: sha(seqText),
        defRows: rows.length,
        transitions: sha(trText),
        lost: loss.total,
        recovered: rows.filter((r) => r.recovered).length,
        tags: raw.filter((e) => e.event_type === "turnover_lost").length,
      };
    }
    console.log("ACTUALS::" + JSON.stringify(out));
  });
});
