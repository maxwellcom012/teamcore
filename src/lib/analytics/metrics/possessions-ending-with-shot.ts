import { registerMetric } from "../core/metric-registry";
import { possessionsEndingWithShot } from "./_chance-helpers";

registerMetric({
  id: "possessions_ending_with_shot",
  label: "Possessions Ending With Shot",
  category: "possession",
  tags: ["chance_creation"],
  description: "Possessions whose final event is a shot.",
  compute: (ctx) => ({
    metricId: "possessions_ending_with_shot",
    label: "Possessions Ending With Shot",
    category: "possession",
    total: possessionsEndingWithShot(ctx).length,
  }),
});
