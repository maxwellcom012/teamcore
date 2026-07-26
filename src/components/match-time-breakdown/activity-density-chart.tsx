import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { chartTooltipProps } from "@/components/common/chart-tooltip";
import { categoryColor } from "@/lib/time-breakdown/core/action-catalog";
import { formatSeconds } from "@/lib/time-breakdown/excel/time";
import type { StoredActionRow } from "@/lib/time-breakdown/core/types";

interface Props {
  rows: StoredActionRow[];
  /** Bucket size in seconds. Default 60s = per-minute density. */
  bucketSeconds?: number;
  /** Minimum consecutive empty seconds to flag as a "gap". Default 120s. */
  gapThresholdSeconds?: number;
  className?: string;
}

interface Bucket {
  minute: number;
  startSec: number;
  attacking: number;
  defending: number;
  total: number;
}

interface Gap {
  startSec: number;
  endSec: number;
}

// Modern activity density chart: shows per-minute event rate across the half,
// split by attacking vs defending, and highlights long dead zones (gaps).
export function ActivityDensityChart({
  rows,
  bucketSeconds = 60,
  gapThresholdSeconds = 120,
  className,
}: Props) {
  const { data, maxSec, gaps, totals } = useMemo(() => {
    const all: { t: number; cat: "attacking" | "defending" }[] = [];
    for (const r of rows) {
      for (const t of r.timestamps_seconds) all.push({ t, cat: r.category });
    }
    const maxObserved = all.reduce((m, x) => Math.max(m, x.t), 0);
    const maxSecLocal = Math.max(bucketSeconds * 5, Math.ceil(maxObserved / bucketSeconds) * bucketSeconds);
    const buckets: Bucket[] = [];
    for (let s = 0; s < maxSecLocal; s += bucketSeconds) {
      buckets.push({
        minute: Math.round(s / 60),
        startSec: s,
        attacking: 0,
        defending: 0,
        total: 0,
      });
    }
    for (const { t, cat } of all) {
      const idx = Math.min(buckets.length - 1, Math.floor(t / bucketSeconds));
      buckets[idx][cat] += 1;
      buckets[idx].total += 1;
    }

    // Detect gaps: sorted timestamps -> find intervals >= threshold with no events.
    const sorted = all.map((x) => x.t).sort((a, b) => a - b);
    const gapsLocal: Gap[] = [];
    let prev = 0;
    for (const t of sorted) {
      if (t - prev >= gapThresholdSeconds) gapsLocal.push({ startSec: prev, endSec: t });
      prev = t;
    }
    if (maxSecLocal - prev >= gapThresholdSeconds) {
      gapsLocal.push({ startSec: prev, endSec: maxSecLocal });
    }

    const totalsLocal = {
      total: all.length,
      attacking: all.filter((x) => x.cat === "attacking").length,
      defending: all.filter((x) => x.cat === "defending").length,
      gaps: gapsLocal.length,
    };

    return { data: buckets, maxSec: maxSecLocal, gaps: gapsLocal, totals: totalsLocal };
  }, [rows, bucketSeconds, gapThresholdSeconds]);

  if (rows.length === 0) return null;

  const atkColor = categoryColor("attacking");
  const defColor = categoryColor("defending");

  return (
    <div className={"rounded-xl border border-border/60 bg-card/40 p-4 " + (className ?? "")}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: atkColor }} />
            Attacking
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: defColor }} />
            Defending
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-sm bg-muted-foreground/30" />
            Gap ≥ {Math.round(gapThresholdSeconds / 60)}′
          </span>
        </div>
        <div className="text-xs text-muted-foreground">
          {totals.total} events · {totals.gaps} gap{totals.gaps === 1 ? "" : "s"}
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
            <defs>
              <linearGradient id="td-atk" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={atkColor} stopOpacity={0.7} />
                <stop offset="100%" stopColor={atkColor} stopOpacity={0.05} />
              </linearGradient>
              <linearGradient id="td-def" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={defColor} stopOpacity={0.7} />
                <stop offset="100%" stopColor={defColor} stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
            <XAxis
              dataKey="startSec"
              type="number"
              domain={[0, maxSec]}
              ticks={buildTicks(maxSec)}
              tickFormatter={(v: number) => `${Math.round(v / 60)}′`}
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              stroke="hsl(var(--border))"
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              stroke="hsl(var(--border))"
              width={32}
            />
            <Tooltip
              {...chartTooltipProps}
              labelFormatter={(v: number) =>
                `${formatSeconds(v)} – ${formatSeconds(v + bucketSeconds)}`
              }
              formatter={(value: number, name) => [value, name]}
            />
            {gaps.map((g, i) => (
              <ReferenceArea
                key={i}
                x1={g.startSec}
                x2={g.endSec}
                y1={0}
                fill="hsl(var(--muted-foreground))"
                fillOpacity={0.12}
                stroke="hsl(var(--muted-foreground))"
                strokeOpacity={0.25}
                strokeDasharray="3 3"
                ifOverflow="extendDomain"
              />
            ))}
            <Area
              type="monotone"
              dataKey="attacking"
              stackId="1"
              stroke={atkColor}
              strokeWidth={2}
              fill="url(#td-atk)"
              name="Attacking"
            />
            <Area
              type="monotone"
              dataKey="defending"
              stackId="1"
              stroke={defColor}
              strokeWidth={2}
              fill="url(#td-def)"
              name="Defending"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {gaps.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
          <span className="text-muted-foreground">Silent windows:</span>
          {gaps.map((g, i) => (
            <span
              key={i}
              className="rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.5 font-mono text-muted-foreground"
            >
              {formatSeconds(g.startSec)}–{formatSeconds(g.endSec)}
              <span className="ml-1 opacity-70">
                ({Math.round((g.endSec - g.startSec) / 60)}′)
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function buildTicks(maxSec: number): number[] {
  const step = maxSec > 3600 ? 600 : maxSec > 1800 ? 300 : 120;
  const out: number[] = [];
  for (let s = 0; s <= maxSec; s += step) out.push(s);
  if (out[out.length - 1] !== maxSec) out.push(maxSec);
  return out;
}
