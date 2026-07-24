import { registerMetric } from "../core/metric-registry";
import { SCA_WINDOW, shotCreatingActions } from "./_chance-helpers";

registerMetric({
  id: "shot_creating_actions",
  label: "Shot Creating Actions",
  category: "attacking",
  tags: ["chance_creation"],
  description: "Actions in the two events preceding a shot within the same possession.",
  compute: (ctx) => ({
    metricId: "shot_creating_actions",
    label: "Shot Creating Actions",
    category: "attacking",
    total: shotCreatingActions(ctx).length,
    meta: { heuristic: true, window: SCA_WINDOW },
  }),
});
