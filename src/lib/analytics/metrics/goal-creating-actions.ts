import { registerMetric } from "../core/metric-registry";
import { SCA_WINDOW, goalCreatingActions } from "./_chance-helpers";

registerMetric({
  id: "goal_creating_actions",
  label: "Goal Creating Actions",
  category: "attacking",
  tags: ["chance_creation"],
  description: "Actions in the two events preceding a goal within the same possession.",
  compute: (ctx) => ({
    metricId: "goal_creating_actions",
    label: "Goal Creating Actions",
    category: "attacking",
    total: goalCreatingActions(ctx).length,
    meta: { heuristic: true, window: SCA_WINDOW },
  }),
});
