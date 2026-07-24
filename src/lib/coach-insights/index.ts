// Coach Insights Engine — Phase 6E.2
//
// Pipeline: Analytics → Intelligence → Coach Insights.
//
// Pure domain library. No UI, no DB, no React. Rules self-register via a
// plugin registry and receive only IntelligenceFindings + MetricResults +
// MatchMetadata.

export * from "./core";

// Importing this module ensures all built-in rules are registered.
import "./rules";
