// Match-level goal-face panel for the Shot Map. Presentation only: every
// number comes from the canonical summarizeGoalFace() over the same events
// the pitch draws, so it can never disagree with the PDF or Team Profile.

import { useMemo } from "react";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { summarizeGoalFace } from "@/lib/matches/goal-face-summary";
import {
  GOAL_PLACEMENT_CELLS,
  GOAL_PLACEMENT_LABEL,
  type GoalPlacement,
} from "@/lib/matches/goal-placement";

export function VizGoalFace({ events }: { events: OverlayEvent[] }) {
  const s = useMemo(() => summarizeGoalFace(events), [events]);
  const placed = s.total - s.untagged;
  const max = Math.max(1, ...GOAL_PLACEMENT_CELLS.map((c) => s.cells[c].shots));

  const Miss = ({ p }: { p: GoalPlacement }) => (
    <div className="flex h-full items-center justify-center rounded-md border border-dashed px-2 py-1 text-center text-[11px] text-muted-foreground">
      {GOAL_PLACEMENT_LABEL[p]}{" "}
      <span className="ml-1 font-semibold tabular-nums text-foreground">{s.cells[p].shots}</span>
    </div>
  );

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="mb-3 flex min-w-0 items-baseline justify-between gap-3">
        <h3 className="truncate text-sm font-semibold">Where shots went on goal</h3>
        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
          {placed}/{s.total} placed
        </span>
      </div>
      {placed === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
          No shot in this view has a goal placement tagged. Use “Where on goal” when tagging a shot.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="mx-auto w-full max-w-sm"><Miss p="over" /></div>
          <div className="mx-auto flex w-full max-w-xl items-stretch gap-2">
            <div className="w-20 shrink-0"><Miss p="wide_left" /></div>
            <div className="grid flex-1 grid-cols-3 grid-rows-3 gap-px overflow-hidden rounded-t-md border-4 border-b-0 border-foreground/80 bg-border">
              {GOAL_PLACEMENT_CELLS.map((c) => {
                const cell = s.cells[c];
                const a = cell.shots / max;
                return (
                  <div
                    key={c}
                    title={GOAL_PLACEMENT_LABEL[c]}
                    className="relative flex aspect-[3/2] flex-col items-center justify-center bg-card"
                  >
                    <div className="absolute inset-0 bg-primary" style={{ opacity: cell.shots ? 0.15 + a * 0.55 : 0 }} />
                    <span className="relative text-base font-bold tabular-nums">{cell.shots || ""}</span>
                    {cell.shots > 0 && (
                      <span className="relative text-[10px] tabular-nums text-muted-foreground">
                        {cell.goals}G · {cell.xg.toFixed(2)} xG
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="w-20 shrink-0"><Miss p="wide_right" /></div>
          </div>
          {s.untagged > 0 && (
            <p className="text-center text-[11px] text-muted-foreground">
              {s.untagged} shot{s.untagged === 1 ? "" : "s"} without a tagged placement are not shown.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
