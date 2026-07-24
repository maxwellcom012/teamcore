// Tactical Profile Engine — Phase 6E.2
//
// Pipeline: Analytics → Intelligence → Coach Insights → Tactical Profile.
//
// Pure domain library. No UI, no DB, no React. Profiles self-register via
// a plugin registry and receive only CoachInsights + IntelligenceFindings
// + MetricResults + MatchMetadata.

export * from "./core";

// Importing this module ensures all built-in profiles are registered.
import "./profiles";
