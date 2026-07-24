// Dashboard Data Engine — Phase 7B.2
//
// Headless, UI-independent transformation of an AnalysisWorkspace into
// dashboard-ready widgets. No React, no charts, no HTTP, no DB.

export * from "./core";
// Side-effect import: registers all built-in widgets.
import "./widgets";
export * as widgets from "./widgets";
