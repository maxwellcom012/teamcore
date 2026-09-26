// Dangerous passes map — every completed pass that entered the box, entered the
// final third, or progressed the ball, drawn exactly as tagged (start → end).
// Filter by type and by passer. Our team only; nothing is estimated.

import { useMemo, useState } from "react";
import type { DangerousKind, DangerousPass } from "@/lib/team-passing";
import { PitchFrame, px, Empty } from "./passing-primitives";
import type { NetworkPlayer } from "./pass-network-map";

const KINDS: { key: DangerousKind; label: string; color: string }[] = [
  { key: "box", label: "Into the box", color: "#f97316" },
  { key: "final_third", label: "Into final third", color: "#a855f7" },
  { key: "progressive", label: "Progressive", color: "#3b82f6" },
];

export function DangerousPassesMap({
  passes,
  roster,
}: {
  passes: readonly DangerousPass[];
  roster: Map<string, NetworkPlayer>;
}) {
  const [active, setActive] = useState<Set<DangerousKind>>(
    new Set(["box"]),
  );
  const [player, setPlayer] = useState<string>("all");

  const passers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of passes) if (p.playerId && roster.has(p.playerId)) counts.set(p.playerId, (counts.get(p.playerId) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [passes, roster]);

  const shown = passes.filter(
    (p) => active.has(p.kind) && (player === "all" || p.playerId === player),
  );

  if (passes.length === 0) {
    return <Empty>No completed pass with both ends tagged progressed the ball yet.</Empty>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {KINDS.map((k) => {
          const on = active.has(k.key);
          const n = passes.filter((p) => p.kind === k.key && (player === "all" || p.playerId === player)).length;
          return (
            <button
              key={k.key}
              type="button"
              onClick={() => {
                const next = new Set(active);
                if (on) next.delete(k.key);
                else next.add(k.key);
                setActive(next);
              }}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                on ? "border-border bg-muted" : "border-border/40 opacity-50"
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: k.color }} />
              {k.label} <span className="tabular-nums text-muted-foreground">{n}</span>
            </button>
          );
        })}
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
      <PitchFrame>
        <defs>
          {KINDS.map((k) => (
            <marker
              key={k.key}
              id={`dp-head-${k.key}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="4"
              markerHeight="4"
              orient="auto"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={k.color} />
            </marker>
          ))}
        </defs>
        {[...shown]
          .sort((a, b) => KINDS.findIndex((k) => k.key === b.kind) - KINDS.findIndex((k) => k.key === a.kind))
          .map((p) => {
            const k = KINDS.find((x) => x.key === p.kind)!;
            return (
              <line
                key={p.id}
                x1={px(p.x1)}
                y1={p.y1}
                x2={px(p.x2)}
                y2={p.y2}
                stroke={k.color}
                strokeWidth={0.45}
                opacity={shown.length > 300 ? 0.35 : shown.length > 100 ? 0.55 : 0.85}
                markerEnd={`url(#dp-head-${k.key})`}
              />
            );
          })}
      </PitchFrame>
      {shown.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">No passes match these filters.</p>
      ) : null}
    </div>
  );
}
