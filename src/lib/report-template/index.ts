// Report Template Engine — Phase 7A.2
//
// Pure domain library. No UI, no DB, no React, no PDF. Templates
// self-register via a plugin registry and receive only ReportSection[]
// + MatchMetadata + scope.

export * from "./core";

// Importing this module ensures all built-in templates are registered.
import "./templates";
