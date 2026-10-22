// Interactive legend. Chips with a `match` predicate toggle visibility of the
// events they describe; chips without one stay informational.

import type { LegendItem } from "../map-engine/map-types";
import { cn } from "@/lib/utils";
import { ShotGlyph } from "@/components/analysis/shot-glyph";

export function VizLegend({
  items,
  hidden,
  onToggle,
  counts,
}: {
  items: LegendItem[];
  hidden: ReadonlySet<string>;
  onToggle: (label: string) => void;
  counts?: Record<string, number>;
}) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {items.map((it) => {
        const interactive = !!it.match;
        const off = hidden.has(it.label);
        return (
          <button
            key={it.label}
            type="button"
            disabled={!interactive}
            aria-pressed={interactive ? !off : undefined}
            onClick={() => interactive && onToggle(it.label)}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors",
              interactive ? "cursor-pointer hover:bg-muted" : "cursor-default",
              off ? "border-dashed opacity-45" : "bg-card/70",
            )}
          >
            <LegendGlyph item={it} />
            <span className={cn("font-medium", off && "line-through")}>{it.label}</span>
            {counts?.[it.label] != null && (
              <span className="tabular-nums text-muted-foreground">{counts[it.label]}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function LegendGlyph({ item }: { item: LegendItem }) {
  const shape = item.shape ?? "dot";
  if (shape === "goal") {
    return <svg width="16" height="16" viewBox="-5 -5 10 10" aria-hidden="true"><ShotGlyph x={0} y={0} radius={2.8} outcome="goal" color={item.color} /></svg>;
  }
  if (shape === "line" || shape === "dashed") {
    return (
      <svg width="18" height="8" viewBox="0 0 18 8" aria-hidden>
        <line
          x1="1"
          y1="4"
          x2="17"
          y2="4"
          stroke={item.color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray={shape === "dashed" ? "3 2" : undefined}
        />
      </svg>
    );
  }
  if (shape === "arrow") {
    return (
      <svg width="20" height="8" viewBox="0 0 20 8" aria-hidden>
        <path
          d="M 1 4 L 15 4 M 13 2 L 16 4 L 13 6"
          stroke={item.color}
          strokeWidth="1.5"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (shape === "x") {
    return (
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
        <path
          d="M 1 1 L 9 9 M 9 1 L 1 9"
          stroke={item.color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <span
      aria-hidden
      className="inline-block h-2.5 w-2.5 rounded-full"
      style={{ background: item.color }}
    />
  );
}
