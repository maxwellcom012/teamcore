// Goal-face placement: where a shot crossed (or was aimed at) the goal frame,
// as seen from the shooter. Stored only in match_events.metadata.goal_placement
// and only when the tagger picks it — never inferred.

export const GOAL_PLACEMENT_CELLS = [
  "top_left", "top_center", "top_right",
  "mid_left", "mid_center", "mid_right",
  "low_left", "low_center", "low_right",
] as const;
export const GOAL_PLACEMENT_MISSES = ["over", "wide_left", "wide_right"] as const;

export type GoalPlacement =
  | (typeof GOAL_PLACEMENT_CELLS)[number]
  | (typeof GOAL_PLACEMENT_MISSES)[number];

const ALL = new Set<string>([...GOAL_PLACEMENT_CELLS, ...GOAL_PLACEMENT_MISSES]);

export function readGoalPlacement(metadata: unknown): GoalPlacement | null {
  const v = (metadata as { goal_placement?: unknown } | null)?.goal_placement;
  return typeof v === "string" && ALL.has(v) ? (v as GoalPlacement) : null;
}

export const GOAL_PLACEMENT_LABEL: Record<GoalPlacement, string> = {
  top_left: "Top left", top_center: "Top centre", top_right: "Top right",
  mid_left: "Middle left", mid_center: "Middle", mid_right: "Middle right",
  low_left: "Bottom left", low_center: "Bottom centre", low_right: "Bottom right",
  over: "Over", wide_left: "Wide left", wide_right: "Wide right",
};
