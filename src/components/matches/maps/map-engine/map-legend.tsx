// Legend chip row. Colors come from the plugin, so the visual language
// stays consistent with the tagging palette (event-colors.ts).

import type { LegendItem } from "./map-types";

export function MapLegend({ items }: { items: LegendItem[] }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border bg-card/60 px-3 py-2 text-xs">
      {items.map((it) => (
        <div key={it.label} className="flex items-center gap-1.5 text-muted-foreground">
          <LegendGlyph item={it} />
          <span>{it.label}</span>
        </div>
      ))}
    </div>
  );
}

function LegendGlyph({ item }: { item: LegendItem }) {
  const shape = item.shape ?? "dot";
  if (shape === "line" || shape === "dashed") {
    return (
      <svg width="20" height="8" viewBox="0 0 20 8">
        <line
          x1="1"
          y1="4"
          x2="19"
          y2="4"
          stroke={item.color}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray={shape === "dashed" ? "3 2" : undefined}
        />
      </svg>
    );
  }
  if (shape === "arrow") {
    return (
      <svg width="22" height="8" viewBox="0 0 22 8">
        <path
          d="M 1 4 L 17 4 M 15 2 L 18 4 L 15 6"
          stroke={item.color}
          strokeWidth="1.4"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (shape === "x") {
    return (
      <svg width="10" height="10" viewBox="0 0 10 10">
        <path
          d="M 1 1 L 9 9 M 9 1 L 1 9"
          stroke={item.color}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: item.color }} />
  );
}
