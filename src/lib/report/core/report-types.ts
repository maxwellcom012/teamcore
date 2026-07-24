// Report Engine — Phase 7A.1
//
// Section definition contract. Each section assembles ONLY — no
// calculations, no football logic, no percentages.

import type { ReportContext } from "./report-context";
import type { ReportSection } from "./report-result";

export type ReportSectionCategory =
  | "overview"
  | "build_up"
  | "progression"
  | "attacking"
  | "defensive"
  | "transition"
  | "set_pieces"
  | "summary";

export interface ReportSectionDefinition {
  id: string;                          // stable section id
  title: string;                       // short human label
  category: ReportSectionCategory;     // section family
  order?: number;                      // canonical display order; lower first
  description?: string;
  priority?: number;                   // registry sort order; lower runs first

  // Optional descriptive metadata — engine does not gate on these.
  requiresProfiles?: string[];         // profile ids consulted
  requiresInsights?: string[];         // coach insight ids consulted
  requiresFindings?: string[];         // intelligence rule ids consulted
  requiresMetrics?: string[];          // metric ids consulted

  // Emits zero or one section for its category.
  evaluate: (ctx: ReportContext) => ReportSection | null;
}
