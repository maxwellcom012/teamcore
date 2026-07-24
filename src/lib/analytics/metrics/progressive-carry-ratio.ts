import { registerMetric } from "../core/metric-registry";
import { filterPairs } from "./_helpers";
import { isCarryPair } from "./_progression-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "progressive_carry_ratio",
  label: "Progressive Carry Ratio",
  category: "carrying",
  tags: ["style", "progression"],
  description: "Share of carries classified as progressive (0..1).",
  compute: (ctx) => {
    const carries = filterPairs(ctx, isCarryPair);
    const prog = carries.filter((p) => p.context.isProgressive).length;
    return {
      metricId: "progressive_carry_ratio",
      label: "Progressive Carry Ratio",
      category: "carrying",
      total: carries.length,
      value: ratio(prog, carries.length),
    };
  },
});
