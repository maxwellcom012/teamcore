// Goal-face view: shots counted in the 3×3 frame cell (or miss band) the
// tagger chose. Presentation only — placement, outcome and xG arrive from
// @/lib/team-attacking unchanged.

import type { GoalFaceShot } from "@/lib/team-attacking/analysis";
import { GOAL_PLACEMENT_CELLS, GOAL_PLACEMENT_LABEL, type GoalPlacement } from "@/lib/matches/goal-placement";
import { Empty } from "@/components/team-passing/passing-primitives";

export function GoalFaceMap({ shots }: { shots: readonly GoalFaceShot[] }) {
  const placed = shots.filter((s) => s.placement != null);
  const untagged = shots.length - placed.length;
  if (placed.length === 0)
    return (
      <Empty>
        No shot has a goal placement tagged yet. Pick “Where on goal” when tagging a shot to fill this view.
      </Empty>
    );

  const stat = (p: GoalPlacement) => {
    const rows = placed.filter((s) => s.placement === p);
    return { n: rows.length, goals: rows.filter((r) => r.goal).length, xg: rows.reduce((a, r) => a + (r.xg ?? 0), 0) };
  };
  const max = Math.max(1, ...GOAL_PLACEMENT_CELLS.map((c) => stat(c).n));

  const Miss = ({ p }: { p: GoalPlacement }) => {
    const s = stat(p);
    return (
      <div className="rounded-md border border-dashed border-border px-2 py-1 text-center text-[11px] text-muted-foreground">
        {GOAL_PLACEMENT_LABEL[p]} <span className="tabular-nums text-foreground">{s.n}</span>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="mx-auto w-full max-w-md">
        <Miss p="over" />
      </div>
      <div className="mx-auto flex w-full max-w-xl items-stretch gap-2">
        <div className="flex w-20 items-center"><Miss p="wide_left" /></div>
        <div className="grid flex-1 grid-cols-3 gap-1 rounded-t-sm border-4 border-b-0 border-foreground/80 p-1">
          {GOAL_PLACEMENT_CELLS.map((c) => {
            const s = stat(c);
            return (
              <div
                key={c}
                title={`${GOAL_PLACEMENT_LABEL[c]}: ${s.n} shots, ${s.goals} goals, ${s.xg.toFixed(2)} xG`}
                className="relative flex aspect-[4/3] flex-col items-center justify-center rounded-[2px] border border-border/40"
                style={{ background: `color-mix(in oklab, var(--accent) ${Math.round((s.n / max) * 70)}%, transparent)` }}
              >
                <span className="text-lg font-semibold tabular-nums">{s.n}</span>
                <span className="text-[10px] text-muted-foreground">
                  {s.goals} goal{s.goals === 1 ? "" : "s"} · {s.xg.toFixed(2)} xG
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex w-20 items-center"><Miss p="wide_right" /></div>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Seen from the shooter. {placed.length} shots placed{untagged > 0 ? `; ${untagged} have no placement tagged and are not shown` : ""}.
      </p>
    </div>
  );
}
