// Build-Up Route Map — reconstructs each tagged build-up as a connected
// passing route on the pitch (GK → CB → #6 → RW → ST) with player labels,
// exact receive/release points, direction arrows and the sequence outcome.

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PitchSurface } from "@/components/live-analysis/pitch-surface";
import { LiveMapCard } from "./live-map-card";
import { OUTCOME_LABELS, type LiveOutcome } from "@/lib/live-analysis/taxonomy";
import { isSuccessfulSequence, type BuildUpSequence } from "@/lib/live-analysis/sequence-passes";

const OK = "var(--map-positive)";
const BAD = "var(--map-negative)";

type StateFilter = "all" | "success" | "fail";

export function BuildUpRouteMap({
  sequences,
  playerLabel,
  playerName,
}: {
  sequences: BuildUpSequence[];
  playerLabel: (id: string | null) => string;
  playerName: (id: string | null) => string;
}) {
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [outcome, setOutcome] = useState<LiveOutcome | "all">("all");
  const [playerId, setPlayerId] = useState<string | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const outcomes = useMemo(
    () => [...new Set(sequences.map((s) => s.outcome).filter((o): o is LiveOutcome => !!o))],
    [sequences],
  );
  const players = useMemo(() => {
    const ids = new Set<string>();
    for (const s of sequences) for (const id of s.routeIds) if (id) ids.add(id);
    return [...ids];
  }, [sequences]);

  const filtered = useMemo(
    () =>
      sequences.filter((s) => {
        const ok = isSuccessfulSequence(s.outcome);
        if (stateFilter === "success" && !ok) return false;
        if (stateFilter === "fail" && ok) return false;
        if (outcome !== "all" && s.outcome !== outcome) return false;
        if (playerId !== "all" && !s.routeIds.includes(playerId)) return false;
        return true;
      }),
    [sequences, stateFilter, outcome, playerId],
  );

  const shown = selectedId ? filtered.filter((s) => s.id === selectedId) : filtered;
  const selected = selectedId ? (sequences.find((s) => s.id === selectedId) ?? null) : null;
  const successCount = filtered.filter((s) => isSuccessfulSequence(s.outcome)).length;
  const passCount = filtered.reduce((n, s) => n + s.passes.length, 0);

  const chip = (active: boolean) => (active ? "default" : "outline");

  return (
    <LiveMapCard
      title="Build-Up Route Map"
      explanation="How we built: every pass of each build-up, in order, with the players involved and where it broke down."
      kpis={[
        { label: "Build-ups", value: filtered.length },
        { label: "Successful", value: successCount },
        {
          label: "Success %",
          value: filtered.length ? `${Math.round((successCount / filtered.length) * 100)}%` : "—",
        },
        { label: "Passes", value: passCount },
      ]}
      legend={[
        { label: "Successful build-up", color: OK },
        { label: "Unsuccessful / lost", color: BAD },
      ]}
      filters={
        <>
          {(["all", "success", "fail"] as StateFilter[]).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={chip(stateFilter === f)}
              className="h-7 px-2 text-xs"
              onClick={() => setStateFilter(f)}
            >
              {f === "all" ? "All" : f === "success" ? "Successful" : "Unsuccessful"}
            </Button>
          ))}
          <select
            className="h-7 rounded-md border bg-background px-1.5 text-xs"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as LiveOutcome | "all")}
          >
            <option value="all">All outcomes</option>
            {outcomes.map((o) => (
              <option key={o} value={o}>
                {OUTCOME_LABELS[o]}
              </option>
            ))}
          </select>
          <select
            className="h-7 rounded-md border bg-background px-1.5 text-xs"
            value={playerId}
            onChange={(e) => setPlayerId(e.target.value)}
          >
            <option value="all">All players</option>
            {players.map((id) => (
              <option key={id} value={id}>
                {playerLabel(id)} · {playerName(id)}
              </option>
            ))}
          </select>
          <select
            className="h-7 max-w-[190px] rounded-md border bg-background px-1.5 text-xs"
            value={selectedId ?? "all"}
            onChange={(e) => setSelectedId(e.target.value === "all" ? null : e.target.value)}
          >
            <option value="all">All sequences</option>
            {filtered.map((s) => (
              <option key={s.id} value={s.id}>
                {s.minute}&apos; {s.routeIds.map((i) => playerLabel(i)).join(" → ")}
              </option>
            ))}
          </select>
        </>
      }
      footer={
        selected ? (
          <div className="rounded-md border p-2 text-xs">
            <p className="font-semibold">
              {selected.minute}&apos;{String(selected.second).padStart(2, "0")} ·{" "}
              {selected.outcome ? OUTCOME_LABELS[selected.outcome] : "—"}
            </p>
            <p className="mt-1">
              {selected.passes
                .map((p) => `${playerLabel(p.passerId)} → ${playerLabel(p.receiverId)}`)
                .join(" · ")}
            </p>
            {selected.note && <p className="mt-1 text-muted-foreground">{selected.note}</p>}
            <p className="mt-1 text-[10px] text-muted-foreground">
              Video clip playback will attach here once video integration is enabled.
            </p>
          </div>
        ) : (
          <p className="text-[10px] text-muted-foreground">
            Click a route on the pitch to open its passes.
          </p>
        )
      }
    >
      <PitchSurface className="aspect-[3/2]">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          <defs>
            <marker id="lam-ok" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
              <path d="M0,0 L4,2 L0,4 z" fill={OK} />
            </marker>
            <marker id="lam-bad" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
              <path d="M0,0 L4,2 L0,4 z" fill={BAD} />
            </marker>
          </defs>
          {shown.map((s) => {
            const ok = isSuccessfulSequence(s.outcome);
            const stroke = ok ? OK : BAD;
            return (
              <g
                key={s.id}
                className="cursor-pointer"
                onClick={() => setSelectedId(selectedId === s.id ? null : s.id)}
                opacity={selectedId && selectedId !== s.id ? 0.15 : 0.95}
              >
                {s.passes.map((p) => (
                  <line
                    key={p.order}
                    x1={p.from.x}
                    y1={p.from.y}
                    x2={p.to.x}
                    y2={p.to.y}
                    stroke={stroke}
                    strokeWidth={selectedId === s.id ? 0.8 : 0.5}
                    markerEnd={ok ? "url(#lam-ok)" : "url(#lam-bad)"}
                  />
                ))}
              </g>
            );
          })}
        </svg>

        {shown.flatMap((s) => {
          const nodes = s.passes.map((p, i) => ({
            key: `${s.id}-${i}`,
            x: p.from.x,
            y: p.from.y,
            label: `${i + 1}. ${playerLabel(p.passerId)}`,
          }));
          const last = s.passes[s.passes.length - 1];
          if (last) {
            nodes.push({
              key: `${s.id}-end`,
              x: last.to.x,
              y: last.to.y,
              label: `${s.passes.length + 1}. ${playerLabel(last.receiverId)}`,
            });
          }
          const dim = selectedId && selectedId !== s.id;
          return nodes.map((n) => (
            <span
              key={n.key}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-background px-1 text-[8px] font-bold text-foreground"
              style={{ left: `${n.x}%`, top: `${n.y}%`, opacity: dim ? 0.15 : 1 }}
            >
              {n.label}
            </span>
          ));
        })}
      </PitchSurface>

      {filtered.length === 0 && (
        <Badge variant="secondary">No build-up sequences match these filters</Badge>
      )}
    </LiveMapCard>
  );
}
