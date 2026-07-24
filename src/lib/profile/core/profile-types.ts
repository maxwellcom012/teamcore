// Tactical Profile Engine — Phase 6E.2
//
// Rule contract for permanent football identity classifiers.

import type { ProfileContext } from "./profile-context";
import type { TacticalProfile } from "./profile-result";

export type ProfileCategory =
  | "build_up"
  | "progression"
  | "attacking"
  | "defensive"
  | "transition"
  | "possession";

export interface ProfileDefinition {
  id: string;                        // stable profile id
  title: string;                     // short human label
  category: ProfileCategory;         // which identity dimension it emits
  description?: string;
  priority?: number;                 // registry sort order; lower runs first

  // Optional descriptive metadata — engine does not gate on these.
  requiresInsights?: string[];       // coach insight ids consulted
  requiresFindings?: string[];       // intelligence rule ids consulted
  requiresMetrics?: string[];        // metric ids consulted

  // Emits zero or one tactical profile for its category.
  evaluate: (ctx: ProfileContext) => TacticalProfile | null;
}
