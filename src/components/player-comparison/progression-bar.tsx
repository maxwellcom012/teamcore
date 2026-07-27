// Horizontal progression bar for the Player Comparison "Bars" view.
//
// Stateless. Renders a single player's value for one statistic as a bar
// whose fill ratio equals value / rowMax (rowMax = leader value across
// the currently selected players). Missing values render an empty track
// with an em-dash placeholder.
//
// Colour comes from the statistic's category (see src/styles.css tokens).
// The leader inside a row gets a subtle ring + emphasized value.

import { cn } from "@/lib/utils";

export interface ProgressionBarProps {
  /** Player display label (rendered on the left column). */
  playerLabel: string;
  /** Value to display; null/undefined renders "—". */
  value: number | null;
  /** Highest value in the row across all compared players. */
  rowMax: number;
  /** Optional unit suffix (e.g. "%"). */
  unit?: string;
  /** Category id (attacking / creation / defensive / ...). */
  category: string;
  /** True when this player is the row's leader. */
  isLeader: boolean;
  /** True when a lower value is better (reverses "leader" semantics upstream). */
  lowerIsBetter?: boolean;
  /** Optional signed delta vs the row leader (for non-leaders). */
  diffFromLeader?: number | null;
}

const CATEGORY_COLOR: Record<string, string> = {
  attacking: "var(--cat-attacking)",
  creation: "var(--cat-creation)",
  defensive: "var(--cat-defensive)",
  goalkeeping: "var(--cat-goalkeeping)",
  participation: "var(--cat-participation)",
  other: "var(--cat-other)",
};

function formatNumber(n: number | null | undefined, unit?: string): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const s = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return unit ? `${s} ${unit}` : s;
}

function formatDiff(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n === 0) return "";
  const s = Math.abs(n) < 10 ? n.toFixed(2) : n.toFixed(1);
  return n > 0 ? `+${s}` : s;
}

export function ProgressionBar({
  playerLabel,
  value,
  rowMax,
  unit,
  category,
  isLeader,
  diffFromLeader,
}: ProgressionBarProps) {
  const color = CATEGORY_COLOR[category] ?? CATEGORY_COLOR.other;
  const hasValue = value != null && Number.isFinite(value);
  const safeMax = rowMax > 0 ? rowMax : 1;
  const pct = hasValue ? Math.min(100, Math.max(0, (value! / safeMax) * 100)) : 0;

  return (
    <div className="grid grid-cols-[minmax(90px,120px)_1fr_auto] items-center gap-3">
      <span
        className="truncate text-xs text-muted-foreground"
        title={playerLabel}
      >
        {playerLabel}
      </span>

      <div
        className={cn(
          "relative h-2.5 w-full overflow-hidden rounded-full bg-muted/70",
          isLeader && "ring-1 ring-offset-1 ring-offset-background",
        )}
        style={
          isLeader
            ? ({ ["--tw-ring-color" as string]: color } as React.CSSProperties)
            : undefined
        }
      >
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{
            width: `${pct}%`,
            background: color,
            opacity: hasValue ? (isLeader ? 1 : 0.75) : 0,
          }}
        />
      </div>

      <div className="flex items-baseline gap-1 tabular-nums">
        <span
          className={cn(
            "text-sm",
            isLeader ? "font-semibold text-foreground" : "text-muted-foreground",
          )}
          style={isLeader ? { color } : undefined}
        >
          {formatNumber(value, unit)}
        </span>
        {!isLeader && diffFromLeader != null && diffFromLeader !== 0 && hasValue ? (
          <span className="text-[10px] text-muted-foreground">
            ({formatDiff(diffFromLeader)})
          </span>
        ) : null}
      </div>
    </div>
  );
}
