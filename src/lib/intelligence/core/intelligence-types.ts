// Rule definition contract for the Football Intelligence Engine.

import type { IntelligenceContext } from "./intelligence-context";
import type { IntelligenceFinding } from "./intelligence-result";

export interface IntelligenceRuleDefinition {
  id: string;
  title: string;
  // Optional descriptive metadata — engine does not gate on these.
  description?: string;
  priority?: number;               // lower runs first; default 100
  requires?: string[];             // metric ids this rule consults

  // A rule evaluates the context and returns a finding or null.
  evaluate: (ctx: IntelligenceContext) => IntelligenceFinding | null;
}
