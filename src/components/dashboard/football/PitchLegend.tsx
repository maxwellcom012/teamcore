// Legend for football pitch visualizations. Presentation only.
export interface PitchLegendItem {
  id: string;
  label: string;
  color: string;
  shape?: "circle" | "square" | "line";
}

export interface PitchLegendProps {
  items: PitchLegendItem[];
  className?: string;
}

export function PitchLegend({ items, className }: PitchLegendProps) {
  return (
    <ul
      className={
        "flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground " +
        (className ?? "")
      }
    >
      {items.map((it) => (
        <li key={it.id} className="flex items-center gap-2">
          <Swatch color={it.color} shape={it.shape ?? "circle"} />
          <span>{it.label}</span>
        </li>
      ))}
    </ul>
  );
}

function Swatch({
  color,
  shape,
}: {
  color: string;
  shape: NonNullable<PitchLegendItem["shape"]>;
}) {
  if (shape === "square") {
    return (
      <span
        aria-hidden
        className="inline-block h-3 w-3 rounded-sm"
        style={{ backgroundColor: color }}
      />
    );
  }
  if (shape === "line") {
    return (
      <span
        aria-hidden
        className="inline-block h-[2px] w-4 rounded-full"
        style={{ backgroundColor: color }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="inline-block h-3 w-3 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}
