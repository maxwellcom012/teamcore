import { registerMetric } from "../core/metric-registry";
import { pairsByPossession } from "./_helpers";

// Key Pass Chains = possessions containing at least one key pass.
registerMetric({
  id: "key_pass_chains",
  label: "Key Pass Chains",
  category: "attacking",
  tags: ["chance_creation"],
  description: "Possessions containing at least one key pass (event_type = pass_key).",
  compute: (ctx) => {
    const chains = pairsByPossession(ctx);
    let n = 0;
    for (const [, pairs] of chains) {
      if (pairs.some((p) => p.event.event_type === "pass_key")) n++;
    }
    return {
      metricId: "key_pass_chains",
      label: "Key Pass Chains",
      category: "attacking",
      total: n,
    };
  },
});
