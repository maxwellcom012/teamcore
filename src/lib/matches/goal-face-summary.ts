// Goal-face summary from a tagged event array — the match-level counterpart
// of the Team Profile goal-face view. Counts every resolved shot attempt in
// the 3×3 frame cell (or miss band) the tagger chose via "Where on goal".
// Placement is read exactly from match_events.metadata.goal_placement and
// never inferred; shots without a placement are reported as untagged.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { isGoalEvent, isShotAttempt } from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import {
  GOAL_PLACEMENT_CELLS,
  GOAL_PLACEMENT_MISSES,
  readGoalPlacement,
  type GoalPlacement,
} from "@/lib/matches/goal-placement";

export interface GoalFaceCell {
  shots: number;
  goals: number;
  xg: number;
}

export interface GoalFaceSummary {
  /** Per-placement counts (frame cells + miss bands). */
  cells: Record<GoalPlacement, GoalFaceCell>;
  /** Resolved attempts with no goal_placement tagged. */
  untagged: number;
  /** Total resolved attempts considered. */
  total: number;
}

const emptyCell = (): GoalFaceCell => ({ shots: 0, goals: 0, xg: 0 });

export function summarizeGoalFace(events: readonly OverlayEvent[]): GoalFaceSummary {
  const cells = Object.fromEntries(
    [...GOAL_PLACEMENT_CELLS, ...GOAL_PLACEMENT_MISSES].map((p) => [p, emptyCell()]),
  ) as Record<GoalPlacement, GoalFaceCell>;

  const attempts = resolveShotAttempts(events.filter((e) => isShotAttempt(e)));
  let untagged = 0;
  for (const e of attempts) {
    const placement = readGoalPlacement(e.metadata);
    if (!placement) {
      untagged++;
      continue;
    }
    const cell = cells[placement];
    cell.shots++;
    if (isGoalEvent(e)) cell.goals++;
    const xg = typeof e.xg === "number" && Number.isFinite(e.xg) ? e.xg : 0;
    cell.xg += xg;
  }
  return { cells, untagged, total: attempts.length };
}
