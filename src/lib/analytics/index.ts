// Football Analytics Engine — Phase 6D.1
//
// Pipeline: Events → Pitch Orientation → Football Context → Analytics → UI/AI.
//
// Pure domain library. No UI, no DB, no React. Metrics self-register via a
// plugin registry and receive only an AnalyticsContext derived from the
// Football Context layer.

export * from "./core";

// Importing this module ensures all built-in metrics are registered.
import "./metrics";
