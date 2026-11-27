// Progressive carries & dribble runs — every dribble with both ends tagged,
// drawn exactly as recorded. Classification arrives from
// @/lib/team-attacking; this file only draws and filters.

import { useMemo, useState } from "react";
import type { CarryPath } from "@/lib/team-attacking/analysis";
import { PitchFrame, px, Empty } from "@/components/team-passing/passing-primitives";

type Kind = "box" | "progressive" | "other" | "failed";
const KINDS: { key: Kind; label: string; color: string }[] = [
  { key: "box", label: "Carried into the box", color: "var(--accent)" },
  { key: "progressive", label: "Progressive", color: "var(--chart-1)" },
  { key: "other", label: "Other completed", color: "var(--muted-foreground)" },
  { key: "failed", label: "Not completed", color: "var(--destructive)" },
];
const kindOf = (c: CarryPath): Kind =>
  !c.completed ? "failed" : c.boxEntry ? "box" : c.progressive ? "progressive" : "other";

export function CarriesMap({
  paths,
  roster,
}: {
  paths: readonly CarryPath[];
  roster: Map<string, { full_name: string; jersey_number: number | null }>;
}) {
  const [kinds, setKinds] = useState<Set<Kind>>(new Set(["box", "progressive", "failed"]));
  const [player, setPlayer] = useState("all");

  const carriers = useMemo(() => {
    const c = new Map<string, number>();
    for (const p of paths) if (p.playerId && roster.has(p.playerId)) c.set(p.playerId, (c.get(p.playerId) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [paths, roster]);

  if (paths.length === 0) return <Empty>No dribble has both a start and an end point tagged yet.</Empty>;

  const byPlayer = paths.filter((p) => player === "all" || p.playerId === player);
  const shown = byPlayer.filter((p) => kinds.has(kindOf(p)));
  const chip = (on: boolean) =>
    `flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${on ? "border-border bg-muted" : "border-border/40 opacity-50"}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {KINDS.map((k) => (
          <button
            key={k.key}
            type="button"
            aria-pressed={kinds.has(k.key)}
            className={chip(kinds.has(k.key))}
            onClick={() => {
              const n = new Set(kinds);
              if (n.has(k.key)) n.delete(k.key);
              else n.add(k.key);
              setKinds(n);
            }}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: k.color }} />
            {k.label}{" "}
            <span className="tabular-nums text-muted-foreground">{byPlayer.filter((p) => kindOf(p) === k.key).length}</span>
          </button>
        ))}
        <select
          value={player}
          onChange={(e) => setPlayer(e.target.value)}
          className="ml-auto h-8 max-w-full rounded-md border border-border bg-background px-2 text-xs"
          aria-label="Filter by carrier"
        >
          <option value="all">All players</option>
          {carriers.map(([id, n]) => {
            const r = roster.get(id);
            return (
              <option key={id} value={id}>
                {r?.jersey_number != null ? `#${r.jersey_number} ` : ""}
                {r?.full_name ?? "Unknown"} ({n})
              </option>
            );
          })}
        </select>
      </div>
      <PitchFrame>
        <defs>
          {KINDS.map((k) => (
            <marker key={k.key} id={`cr-${k.key}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto">
              <path d="M0,0 L10,5 L0,10 z" fill={k.color} />
            </marker>
          ))}
        </defs>
        {shown.map((p) => {
          const k = kindOf(p);
          const color = KINDS.find((x) => x.key === k)!.color;
          return (
            <g key={p.id}>
              <line
                x1={px(p.x1)}
                y1={p.y1}
                x2={px(p.x2)}
                y2={p.y2}
                stroke={color}
                strokeWidth={k === "box" ? 0.6 : 0.4}
                strokeDasharray="1.2 0.6"
                opacity={shown.length > 150 ? 0.55 : 0.9}
                markerEnd={`url(#cr-${k})`}
              />
              <circle cx={px(p.x1)} cy={p.y1} r={0.6} fill={color} opacity={0.75} />
            </g>
          );
        })}
      </PitchFrame>
      <p className="text-[11px] text-muted-foreground">
        {shown.length} shown. Dashed lines are runs with the ball; progressive means finishing at least 25% closer to the opponent goal, or carrying the ball into the box (runs starting and ending inside our own first 35% do not count).
      </p>
    </div>
  );
}
