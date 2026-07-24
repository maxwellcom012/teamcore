// Coach Insights Engine — Phase 6E.2
//
// Priority — typed enum used by both the rule contract and result contract.

export enum InsightPriority {
  Low = "low",
  Medium = "medium",
  High = "high",
  Critical = "critical",
}

// Rule metadata (definition-only, no evaluation shape yet).
import type { InsightContext } from "./insight-context";
import type { CoachInsight } from "./insight-result";

export interface InsightRuleDefinition {
  id: string;                                // stable insight id
  title: string;                             // short human label
  description?: string;
  priority?: number;                         // registry sort order; lower first
  // Optional descriptive metadata — engine does not gate on these.
  requiresFindings?: string[];               // intelligence rule ids consulted
  requiresMetrics?: string[];                // metric ids consulted
  // A rule evaluates the context and returns zero or one insight.
  evaluate: (ctx: InsightContext) => CoachInsight | null;
}
