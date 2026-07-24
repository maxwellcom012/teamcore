import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";
import { startY } from "./_territory-helpers";

registerMetric({
  id: "average_starting_height",
  label: "Average Starting Height",
  category: "possession",
  tags: ["territory"],
  description: "Mean start-Y in normalized coordinates (0..100 toward opponent goal).",
  compute: (ctx) => ({
    metricId: "average_starting_height",
    label: "Average Starting Height",
    category: "possession",
    total: ctx.pairs.length,
    value: meanBy(ctx.pairs, startY),
  }),
});
