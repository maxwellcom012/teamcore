import { registerMetric } from "../core/metric-registry";
import { possessionsEndingWithShot } from "./_chance-helpers";

registerMetric({
  id: "through_ball_chances",
  label: "Through Ball Chances",
  category: "attacking",
  tags: ["style", "chance_creation"],
  description: "Shot-ending possessions containing at least one through ball.",
  compute: (ctx) => {
    const shots = possessionsEndingWithShot(ctx);
    const n = shots.filter((a) =>
      a.pairs.some((p) => p.event.event_type === "through_ball"),
    ).length;
    return {
      metricId: "through_ball_chances",
      label: "Through Ball Chances",
      category: "attacking",
      total: n,
      meta: { heuristic: true },
    };
  },
});
