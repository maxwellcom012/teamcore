// Football Intelligence Engine — Phase 6E.1
//
// Pipeline: Analytics Engine → Intelligence Engine → (later) Explainability.
//
// Pure domain library. No UI, no DB, no React. Rules self-register via a
// plugin registry and receive only an AnalyticsContext + metric results.

export * from "./core";

// Importing this module ensures all built-in rules are registered.
import "./rules";
