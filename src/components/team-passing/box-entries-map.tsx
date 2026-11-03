// Box entries & cutbacks — every pass that started outside the box and ended
// inside it, drawn exactly as tagged. Type and result arrive from
// @/lib/team-passing; this file only draws and filters.

import { useMemo, useState } from "react";
import type { BoxEntry, BoxEntryKind, BoxEntryResult } from "@/lib/team-passing";
import { PitchFrame, px, Empty } from "./passing-primitives";
import type { NetworkPlayer } from "./pass-network-map";

const KINDS: { key: BoxEntryKind; label: string; dash?: string }[] = [
  { key: "cutback", label: "Cutbacks" },
  { key: "through_ball", label: "Through balls", dash: "1.4 0.8" },
  { key: "cross", label: "Crosses", dash: "0.4 0.8" },
  { key: "pass", label: "Other passes" },
];
const RESULTS: { key: BoxEntryResult; label: string; color: string }[] = [
  { key: "shot", label: "Led to a shot", color: "var(--chart-2)" },
  { key: "completed", label: "Completed", color: "var(--chart-1)" },
  { key: "lost", label: "Not completed", color: "var(--destructive)" },
];

export function BoxEntriesMap({
  data,
  roster,
}: {
  data: { entries: readonly BoxEntry[]; unmeasurable: number; unlinkable: number };
  roster: Map<string, NetworkPlayer>;
}) {
  const { entries } = data;
  const [kinds, setKinds] = useState<Set<BoxEntryKind>>(new Set(KINDS.map((k) => k.key)));
  const [results, setResults] = useState<Set<BoxEntryResult>>(new Set(RESULTS.map((r) => r.key)));
  const [player, setPlayer] = useState("all");

  const passers = useMemo(() => {
    const c = new Map<string, number>();
    for (const e of entries) if (e.playerId && roster.has(e.playerId)) c.set(e.playerId, (c.get(e.playerId) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [entries, roster]);

  if (entries.length === 0) return <Empty>No pass into the box has both ends tagged yet.</Empty>;

  const byPlayer = entries.filter((e) => player === "all" || e.playerId === player);
  const shown = byPlayer.filter((e) => kinds.has(e.kind) && results.has(e.result));
  const toggle = <T,>(set: Set<T>, v: T, apply: (s: Set<T>) => void) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    apply(n);
  };
  const chip = (on: boolean) =>
    `flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${on ? "border-border bg-muted" : "border-border/40 opacity-50"}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {KINDS.map((k) => (
          <button key={k.key} type="button" className={chip(kinds.has(k.key))} onClick={() => toggle(kinds, k.key, setKinds)}>
            <svg width="14" height="4" aria-hidden>
              <line x1="0" y1="2" x2="14" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray={k.dash ? "3 2" : undefined} />
            </svg>
            {k.label} <span className="tabular-nums text-muted-foreground">{byPlayer.filter((e) => e.kind === k.key).length}</span>
          </button>
        ))}
        <select
          value={player}
          onChange={(e) => setPlayer(e.target.value)}
          className="ml-auto h-8 max-w-full rounded-md border border-border bg-background px-2 text-xs"
          aria-label="Filter by passer"
        >
          <option value="all">All passers</option>
          {passers.map(([id, n]) => {
            const r = roster.get(id);
            return (
              <option key={id} value={id}>
                {r?.jersey != null ? `#${r.jersey} ` : ""}
                {r?.name ?? "Unknown"} ({n})
              </option>
            );
          })}
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        {RESULTS.map((r) => (
          <button key={r.key} type="button" className={chip(results.has(r.key))} onClick={() => toggle(results, r.key, setResults)}>
            <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
            {r.label} <span className="tabular-nums text-muted-foreground">{byPlayer.filter((e) => e.result === r.key).length}</span>
          </button>
        ))}
      </div>
      <PitchFrame>
        <defs>
          {RESULTS.map((r) => (
            <marker key={r.key} id={`be-${r.key}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto">
              <path d="M0,0 L10,5 L0,10 z" fill={r.color} />
            </marker>
          ))}
        </defs>
        {shown.map((e) => {
          const r = RESULTS.find((x) => x.key === e.result)!;
          const k = KINDS.find((x) => x.key === e.kind)!;
          return (
            <g key={e.id}>
              <line
                x1={px(e.x1)}
                y1={e.y1}
                x2={px(e.x2)}
                y2={e.y2}
                stroke={r.color}
                strokeWidth={e.kind === "cutback" ? 0.6 : 0.4}
                strokeDasharray={k.dash}
                opacity={shown.length > 150 ? 0.5 : 0.85}
                markerEnd={`url(#be-${e.result})`}
              />
              <circle cx={px(e.x1)} cy={e.y1} r={0.6} fill={r.color} opacity={0.7} />
            </g>
          );
        })}
      </PitchFrame>
      <p className="text-[11px] text-muted-foreground">
        {shown.length} shown. {data.unmeasurable > 0 ? `${data.unmeasurable} final-third passes have no end point and cannot be placed. ` : ""}
        {data.unlinkable > 0 ? `${data.unlinkable} completed entries have no possession tagged, so a following shot cannot be checked.` : ""}
      </p>
    </div>
  );
}
