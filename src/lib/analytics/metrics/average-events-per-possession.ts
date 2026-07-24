import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";

// Distinct from existing `average_possession_events` which is registered
// under a different id — this is the tactical-intelligence variant with the
// standard "average X per possession" naming used by the Phase 6D.4 group.
registerMetric({
  id: "average_events_per_possession",
  label: "Average Events Per Possession",
  category: "possession",
  tags: ["intelligence"],
  description: "Mean number of events per possession.",
  compute: (ctx) => ({
    metricId: "average_events_per_possession",
    label: "Average Events Per Possession",
    category: "possession",
    total: ctx.possessions.length,
    value: meanBy(ctx.possessions, (p) => p.eventCount),
  }),
});
