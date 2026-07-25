export { DashboardPage } from "./dashboard-page";
export { DashboardShell } from "./DashboardShell";
export { DashboardGrid } from "./dashboard-grid";
export { DashboardWidgetRenderer } from "./DashboardWidgetRenderer";
export { DashboardHeader } from "./dashboard-header";
export { DashboardWidget } from "./dashboard-widget";
export { DashboardLoading } from "./dashboard-loading";
export { DashboardEmpty } from "./dashboard-empty";
export { DashboardError } from "./dashboard-error";
// Legacy alias — DashboardLayout is preserved for backward compatibility.
export { DashboardLayout } from "./dashboard-layout";

// Phase 8B — Pages
export { DashboardHomePage } from "./dashboard-home-page";
export { MatchAnalysisPage } from "./match-analysis-page";
export { TeamAnalysisPage } from "./team-analysis-page";
export { OpponentAnalysisPage } from "./opponent-analysis-page";
export { PlayerAnalysisPage } from "./player-analysis-page";
export { TrainingAnalysisPage } from "./training-analysis-page";
export { TeamComparisonPage } from "./team-comparison-page";
export { MatchComparisonPage } from "./match-comparison-page";
export { TournamentAnalysisPage } from "./tournament-analysis-page";
export { SeasonAnalysisPage } from "./season-analysis-page";
export { ScoutingAnalysisPage } from "./scouting-analysis-page";

// Phase 8C — Routing & Navigation
export {
  DASHBOARD_PAGE_ORDER,
  DASHBOARD_PAGE_REGISTRY,
  getDashboardPageComponent,
  getDashboardPageDescriptor,
  type DashboardPageDescriptor,
  type DashboardPageKind,
  type DashboardPageType,
} from "./dashboard-page-factory";
export { DashboardRouter, type DashboardRouterProps } from "./dashboard-router";
export {
  DashboardNavigation,
  type DashboardNavigationProps,
} from "./dashboard-navigation";
export {
  DashboardSidebar,
  type DashboardSidebarProps,
} from "./dashboard-sidebar";
export {
  DashboardBreadcrumb,
  type DashboardBreadcrumbProps,
} from "./dashboard-breadcrumb";

// Phase 8C.2 — Layout helpers (composition only)
export {
  DashboardContent,
  DashboardSection,
  type DashboardSectionProps,
  DashboardSectionHeader,
  type DashboardSectionHeaderProps,
  DashboardTwoColumn,
  type DashboardTwoColumnProps,
  DashboardThreeColumn,
  type DashboardThreeColumnProps,
  DashboardCategorySections,
  type DashboardCategorySectionsProps,
  type DashboardSectionSpec,
  DashboardFootballSection,
  type DashboardFootballSectionProps,
} from "./layout";
