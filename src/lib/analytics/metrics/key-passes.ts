import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";

// A key pass is a pass tagged as chance-creating. Modelled here via the
// dedicated core event `pass_key` (per Phase 6A event taxonomy).
registerMetric({
  id: "key_passes",
  label: "Key Passes",
  category: "attacking",
  tags: ["chance_creation"],
  description: "Passes that directly create a shooting opportunity (event_type = pass_key).",
  compute: (ctx) =>
    makeCountResult(
      "key_passes",
      "Key Passes",
      "attacking",
      filterPairs(ctx, (p) => p.event.event_type === "pass_key"),
    ),
});
