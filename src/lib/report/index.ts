// Report Engine — Phase 7A.1
//
// Pipeline: Analytics → Intelligence → Coach Insights → Profiles → Report.
//
// Pure domain library. No UI, no DB, no React, no PDF, no exports.
// Sections self-register via a plugin registry and receive only Metrics +
// Findings + Insights + Profiles + MatchMetadata.

export * from "./core";

// Importing this module ensures all built-in sections are registered.
import "./sections";
