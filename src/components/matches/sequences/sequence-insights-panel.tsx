// Coach-facing sequence insights. Pure presentation over the shared
// `sequence-insights` layer — every number comes from Sequence Engine output
// already filtered by the workspace filters.

import { useMemo, useState } from "react";
import {
  BREAKDOWN_DIMENSION_LABEL,
  END_BUCKET_LABEL,
  END_BUCKET_ORDER,
  TYPE_GROUP_LABEL,
  entryChannels,
  sequenceBreakdown,
  sequenceEffectiveness,
  startFunnel,
  type BreakdownDimension,
  type ChannelSplit,
  type Measure,
  type MatchSequence,
} from "@/lib/sequences";
import type { PitchChannel } from "@/lib/pitch-orientation";

const pct = (m: Measure) => (m.value == null ? "—" : `${Math.round(m.value * 100)}%`);
const lowSample = (m: Measure) => m.reliability === "insufficient_data";

function Rate({ m, count }: { m: Measure; count: number }) {
  return (
    <td
      className={`px-2 py-1 text-right tabular-nums ${lowSample(m) ? "text-muted-foreground" : ""}`}
      title={`${m.count} of ${m.measurable} measurable${lowSample(m) ? " — small sample" : ""}`}
    >
      {count} <span className="text-[10px] text-muted-foreground">({pct(m)})</span>
    </td>
  );
}

const THIRD_LABEL = { defensive: "GK / defensive third", middle: "Middle third", attacking: "Final third" };
const CH_LABEL: Record<PitchChannel, string> = { left: "Left", central: "Centre", right: "Right" };
const TAB = ["effectiveness", "breakdown", "funnel", "channels"] as const;
const TAB_LABEL = {
  effectiveness: "Effectiveness",
  breakdown: "Where attacks break down",
  funnel: "Start → goal",
  channels: "Entry channels",
};

export function SequenceInsightsPanel({
  sequences,
  activeChannel,
  onChannel,
}: {
  sequences: readonly MatchSequence[];
  activeChannel: string;
  onChannel: (value: string) => void;
}) {
  const [tab, setTab] = useState<(typeof TAB)[number]>("effectiveness");
  const [dim, setDim] = useState<BreakdownDimension>("type");
  const eff = useMemo(() => sequenceEffectiveness(sequences), [sequences]);
  const breakdown = useMemo(() => sequenceBreakdown(sequences, dim), [sequences, dim]);
  const funnel = useMemo(() => startFunnel(sequences), [sequences]);
  const channels = useMemo(() => entryChannels(sequences), [sequences]);
  const usedBuckets = END_BUCKET_ORDER.filter((b) => breakdown.some((r) => r.counts[b] > 0));

  return (
    <section className="rounded-lg border bg-card p-2 shadow-card" aria-label="Sequence insights">
      <div className="mb-2 flex flex-wrap gap-1" role="tablist">
        {TAB.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded px-2 py-1 text-[11px] font-semibold uppercase tracking-wide ${
              tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>

      <div className="max-h-56 overflow-auto text-xs">
        {sequences.length === 0 ? (
          <p className="p-2 text-muted-foreground">No sequences match the current filters.</p>
        ) : tab === "effectiveness" ? (
          <table className="w-full min-w-[34rem]">
            <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-2 py-1 text-left">Type</th>
                <th className="px-2 py-1 text-right">Total</th>
                <th className="px-2 py-1 text-right">Final third</th>
                <th className="px-2 py-1 text-right">Box</th>
                <th className="px-2 py-1 text-right">Shot</th>
                <th className="px-2 py-1 text-right">On target</th>
                <th className="px-2 py-1 text-right">Goal</th>
              </tr>
            </thead>
            <tbody>
              {eff.map((r) => (
                <tr key={r.group} className="border-t border-border/50">
                  <td className="px-2 py-1 font-medium">{TYPE_GROUP_LABEL[r.group]}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{r.total}</td>
                  <Rate m={r.finalThirdRate} count={r.finalThirdEntries} />
                  <Rate m={r.boxRate} count={r.boxEntries} />
                  <Rate m={r.shotRate} count={r.withShot} />
                  <td className="px-2 py-1 text-right tabular-nums">{r.withShotOnTarget}</td>
                  <Rate m={r.goalRate} count={r.withGoal} />
                </tr>
              ))}
            </tbody>
          </table>
        ) : tab === "breakdown" ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] text-muted-foreground">By:</span>
              {(Object.keys(BREAKDOWN_DIMENSION_LABEL) as BreakdownDimension[]).map((d) => (
                <button
                  key={d}
                  onClick={() => setDim(d)}
                  className={`rounded border px-2 py-0.5 text-[11px] ${dim === d ? "border-primary text-primary" : "text-muted-foreground"}`}
                >
                  {BREAKDOWN_DIMENSION_LABEL[d]}
                </button>
              ))}
            </div>
            <table className="w-full min-w-[40rem]">
              <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-2 py-1 text-left">Group</th>
                  <th className="px-2 py-1 text-right">Total</th>
                  {usedBuckets.map((b) => (
                    <th key={b} className="px-2 py-1 text-right">
                      {END_BUCKET_LABEL[b]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {breakdown.map((r) => (
                  <tr key={r.key} className="border-t border-border/50">
                    <td className="px-2 py-1 font-medium">{r.label}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{r.total}</td>
                    {usedBuckets.map((b) => (
                      <td key={b} className="px-2 py-1 text-right tabular-nums">
                        {r.counts[b] || <span className="text-muted-foreground">·</span>}
                        {r.counts[b] > 0 && (
                          <span className="ml-1 text-[10px] text-muted-foreground">
                            {Math.round((r.counts[b] / r.total) * 100)}%
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[10px] text-muted-foreground">
              "Tagging ended" sequences stopped because the tagged data stopped — they are not a
              tactical outcome.
            </p>
          </div>
        ) : tab === "funnel" ? (
          <div className="grid gap-2 sm:grid-cols-3">
            {funnel.map((r) => (
              <div key={r.start} className="rounded border p-2">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide">
                  {THIRD_LABEL[r.start]}
                </div>
                <div className="tabular-nums">{r.total} sequences</div>
                {(
                  [
                    ["Reached final third", r.finalThird],
                    ["Entered box", r.box],
                    ["Produced a shot", r.shot],
                    ["Scored", r.goal],
                  ] as const
                ).map(([label, m]) => (
                  <div key={label} className="flex justify-between gap-2 tabular-nums">
                    <span className="text-muted-foreground">→ {label}</span>
                    <span title={`${m.count} of ${m.measurable} measurable`}>
                      {m.count} ({pct(m)})
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ["final_third", "Final-third entry channel", channels.finalThird],
                ["box", "Box entry channel", channels.box],
              ] as [string, string, ChannelSplit][]
            ).map(([kind, label, sp]) => (
              <div key={kind} className="rounded border p-2">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide">{label}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(["left", "central", "right"] as PitchChannel[]).map((c) => {
                    const value = `${kind}:${c}`;
                    const active = activeChannel === value;
                    return (
                      <button
                        key={c}
                        onClick={() => onChannel(active ? "all" : value)}
                        disabled={sp[c] === 0}
                        aria-pressed={active}
                        className={`rounded border p-1.5 text-center disabled:opacity-40 ${active ? "border-primary bg-primary/10" : "hover:bg-muted"}`}
                        title="Show these sequences"
                      >
                        <div className="text-[10px] uppercase text-muted-foreground">{CH_LABEL[c]}</div>
                        <div className="font-display text-base tabular-nums">{sp[c]}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {sp.measurable ? `${Math.round((sp[c] / sp.measurable) * 100)}%` : "—"}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {sp.unknown > 0 && (
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {sp.unknown} entr{sp.unknown === 1 ? "y" : "ies"} without usable coordinates — channel not assigned.
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
