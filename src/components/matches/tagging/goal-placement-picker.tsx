import { cn } from "@/lib/utils";
import {
  GOAL_PLACEMENT_CELLS,
  GOAL_PLACEMENT_LABEL,
  type GoalPlacement,
} from "@/lib/matches/goal-placement";

/**
 * Compact 2D goal frame for situations against us (a save by our keeper, a
 * goal we conceded). Only the 3×3 mouth is offered: both are on target by
 * definition. Seen from the shooter, exactly like the shot popup.
 */
export function GoalPlacementPicker({
  value,
  onChange,
  label,
}: {
  value: string | null | undefined;
  onChange: (v: GoalPlacement | null) => void;
  label: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium">{label}</span>
        {value ? (
          <button type="button" className="text-[10px] text-muted-foreground underline" onClick={() => onChange(null)}>
            Clear
          </button>
        ) : (
          <span className="text-[10px] text-muted-foreground">seen from the shooter</span>
        )}
      </div>
      <div
        role="group"
        aria-label={label}
        className="rounded-t-sm border-x-4 border-t-4 border-foreground/85 p-1"
        style={{
          aspectRatio: "3 / 1.25",
          backgroundImage:
            "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
          backgroundSize: "10px 10px",
        }}
      >
        <div className="grid h-full grid-cols-3 grid-rows-3 gap-0.5">
          {GOAL_PLACEMENT_CELLS.map((c) => (
            <button
              key={c}
              type="button"
              title={GOAL_PLACEMENT_LABEL[c]}
              aria-label={GOAL_PLACEMENT_LABEL[c]}
              aria-pressed={value === c}
              onClick={() => onChange(c)}
              className={cn(
                "rounded-sm border border-dashed text-[9px] transition",
                value === c
                  ? "border-solid border-primary bg-primary/40 font-semibold text-foreground"
                  : "border-border/60 bg-background/30 text-muted-foreground hover:bg-primary/15",
              )}
            >
              {GOAL_PLACEMENT_LABEL[c]}
            </button>
          ))}
        </div>
      </div>
      <div className="h-0.5 bg-foreground/40" aria-hidden />
    </div>
  );
}
