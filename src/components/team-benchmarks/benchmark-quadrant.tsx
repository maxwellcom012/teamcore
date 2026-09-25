import { useMemo, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { displayedNumber, quantile, type BenchmarkGroup, type BenchmarkPlayer } from "@/lib/team-benchmarks";

// Preset metric pairs per group (X, Y). Only ids present in the group are offered.
const PRESETS: Record<string, [string, string][]> = {
  striker: [["xg", "goals"], ["shots", "shot_accuracy"], ["xg_per_shot", "shots"], ["box_touches", "shots"]],
  attacking_midfielder: [["xg", "goals"], ["key_passes", "chances_created"], ["successful_dribbles", "dribble_success"], ["crosses", "cross_accuracy"]],
  midfielder: [["progressive_passes", "pass_accuracy"], ["possession_won", "duel_success"], ["final_third_passes", "forward_passes"]],
  full_back: [["crosses", "cross_accuracy"], ["tackles", "interceptions"], ["progressive_passes", "final_third_passes"]],
  center_back: [["clearances", "aerial_duel_success"], ["interceptions", "blocks"], ["progressive_passes", "pass_accuracy"]],
  goalkeeper: [["long_balls", "long_ball_accuracy"], ["saves", "pass_accuracy"]],
};

const W = 640;
const H = 420;
const PAD = { l: 52, r: 16, t: 16, b: 44 };

function fmt(n: number) {
  return Math.abs(n) >= 10 ? n.toFixed(0) : n.toFixed(2);
}

export function BenchmarkQuadrant({
  rows,
  group,
  selectedId,
  onSelect,
}: {
  rows: BenchmarkPlayer[];
  group: BenchmarkGroup;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const ids = new Set(group.metrics.map((m) => m.id));
  const presets = (PRESETS[group.id] ?? []).filter(([x, y]) => ids.has(x) && ids.has(y));
  const fallback: [string, string] = [group.metrics[0]!.id, (group.metrics[1] ?? group.metrics[0]!).id];
  const [pairKey, setPairKey] = useState<string>("");
  const pairs = presets.length ? presets : [fallback];
  const pair = pairs.find((p) => p.join("|") === pairKey) ?? pairs[0]!;
  const [xId, yId] = pair;
  const label = (id: string) => group.metrics.find((m) => m.id === id)?.label ?? id;
  const perNinety = (id: string) => group.metrics.find((m) => m.id === id)?.kind === "count" ? " / 90" : "";

  const points = useMemo(
    () =>
      rows
        .map((r) => ({ row: r, x: displayedNumber(r.metrics[xId]), y: displayedNumber(r.metrics[yId]) }))
        .filter((p): p is { row: BenchmarkPlayer; x: number; y: number } => p.x != null && p.y != null),
    [rows, xId, yId],
  );
  const missing = rows.length - points.length;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = (lo: number, hi: number) => {
    const span = hi - lo || Math.abs(hi) || 1;
    return [Math.min(0, lo - span * 0.08), hi + span * 0.12] as const;
  };
  const [x0, x1] = pad(Math.min(...xs, 0), Math.max(...xs, 0));
  const [y0, y1] = pad(Math.min(...ys, 0), Math.max(...ys, 0));
  const sx = (v: number) => PAD.l + ((v - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const sy = (v: number) => H - PAD.b - ((v - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const mx = quantile(xs, 0.5);
  const my = quantile(ys, 0.5);
  const parity = xId === "xg" && yId === "goals";
  const ticks = (a: number, b: number) => Array.from({ length: 5 }, (_, i) => a + ((b - a) * i) / 4);

  const corner = (text: string, x: number, y: number, anchor: "start" | "end") => (
    <text x={x} y={y} textAnchor={anchor} className="fill-muted-foreground text-[10px] uppercase tracking-wider">{text}</text>
  );

  return (
    <div className="flex flex-col gap-3">
      {pairs.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-muted-foreground">Compare</span>
          <Select value={pair.join("|")} onValueChange={setPairKey}>
            <SelectTrigger className="h-8 w-[260px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {pairs.map((p) => (
                <SelectItem key={p.join("|")} value={p.join("|")}>{label(p[0])} vs {label(p[1])}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {points.length < 2 ? (
        <div className="py-12 text-center text-sm text-muted-foreground">Not enough tagged data for these two metrics.</div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[480px]" role="img" aria-label={`${label(xId)} vs ${label(yId)}`}>
            {ticks(x0, x1).map((t) => (
              <g key={`x${t}`}>
                <line x1={sx(t)} x2={sx(t)} y1={PAD.t} y2={H - PAD.b} className="stroke-border/40" />
                <text x={sx(t)} y={H - PAD.b + 14} textAnchor="middle" className="fill-muted-foreground text-[10px]">{fmt(t)}</text>
              </g>
            ))}
            {ticks(y0, y1).map((t) => (
              <g key={`y${t}`}>
                <line x1={PAD.l} x2={W - PAD.r} y1={sy(t)} y2={sy(t)} className="stroke-border/40" />
                <text x={PAD.l - 6} y={sy(t) + 3} textAnchor="end" className="fill-muted-foreground text-[10px]">{fmt(t)}</text>
              </g>
            ))}
            {parity && (
              <line x1={sx(Math.max(x0, y0))} y1={sy(Math.max(x0, y0))} x2={sx(Math.min(x1, y1))} y2={sy(Math.min(x1, y1))} className="stroke-muted-foreground" strokeDasharray="2 4" />
            )}
            {mx != null && <line x1={sx(mx)} x2={sx(mx)} y1={PAD.t} y2={H - PAD.b} className="stroke-primary/60" strokeDasharray="5 4" />}
            {my != null && <line x1={PAD.l} x2={W - PAD.r} y1={sy(my)} y2={sy(my)} className="stroke-primary/60" strokeDasharray="5 4" />}
            {corner(`High ${label(yId)} · low ${label(xId)}`, PAD.l + 6, PAD.t + 12, "start")}
            {corner("High on both", W - PAD.r - 6, PAD.t + 12, "end")}
            {corner("Low on both", PAD.l + 6, H - PAD.b - 6, "start")}
            {corner(`High ${label(xId)} · low ${label(yId)}`, W - PAD.r - 6, H - PAD.b - 6, "end")}
            {points.map(({ row, x, y }) => {
              const active = row.id === selectedId;
              return (
                <g key={row.id} className="cursor-pointer" onClick={() => onSelect(row.id)}>
                  <title>{`${row.name}${row.viaSecondary ? " (secondary position)" : ""} — ${label(xId)} ${fmt(x)}, ${label(yId)} ${fmt(y)}, ${Math.round(row.minutes)} min`}</title>
                  <circle
                    cx={sx(x)}
                    cy={sy(y)}
                    r={active ? 13 : 11}
                    className={active ? "fill-primary stroke-foreground" : row.viaSecondary ? "fill-card stroke-chart-3" : "fill-chart-2/80 stroke-background"}
                    strokeWidth={row.viaSecondary ? 2 : 1.5}
                    strokeDasharray={row.viaSecondary && !active ? "3 2" : undefined}
                  />
                  <text x={sx(x)} y={sy(y) + 3.5} textAnchor="middle" className={`text-[10px] font-semibold ${active ? "fill-primary-foreground" : "fill-foreground"}`}>
                    {row.jerseyNumber ?? "•"}
                  </text>
                  <text x={sx(x)} y={sy(y) - 15} textAnchor="middle" className="fill-foreground text-[10px]">{row.name.split(" ").slice(-1)[0]}</text>
                </g>
              );
            })}
            <text x={(PAD.l + W - PAD.r) / 2} y={H - 8} textAnchor="middle" className="fill-foreground text-[11px]">{label(xId)}{perNinety(xId)}</text>
            <text x={14} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(PAD.t + H - PAD.b) / 2})`} className="fill-foreground text-[11px]">{label(yId)}{perNinety(yId)}</text>
          </svg>
        </div>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Dashed blue lines = group median</span>
        {parity && <span>Dotted diagonal = goals equal xG (above it: finishing better than chances)</span>}
        {rows.some((r) => r.viaSecondary) && <span>Dashed ring = included through secondary position</span>}
        {missing > 0 && <span>{missing} player{missing === 1 ? "" : "s"} without data for these metrics not shown</span>}
      </div>
    </div>
  );
}
