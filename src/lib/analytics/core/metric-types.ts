// A metric is a pure function of AnalyticsContext → MetricResult, packaged
// with metadata that lets the engine describe it without executing it.

import type { AnalyticsContext } from "./analytics-context";
import type { MetricCategory, MetricResult } from "./metric-result";

export interface MetricDefinition {
  id: string;
  label: string;
  category: MetricCategory;
  description?: string;
  // Optional tags for future grouping (e.g. "progression", "chance_creation").
  tags?: string[];

  // Pure. No I/O, no globals, no mutation of input.
  compute: (ctx: AnalyticsContext) => MetricResult;
}
