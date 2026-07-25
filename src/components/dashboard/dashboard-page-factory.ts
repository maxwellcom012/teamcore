// dashboard-page-factory — maps a DashboardPageType to the corresponding
// page component. Single source of truth for the page-type → component map.
//
// Composition only. No engine calls, no logic beyond the mapping.

import type { ComponentType } from "react";

import { DashboardHomePage } from "./dashboard-home-page";
import { MatchAnalysisPage } from "./match-analysis-page";
import { TeamAnalysisPage } from "./team-analysis-page";
import { OpponentAnalysisPage } from "./opponent-analysis-page";
import { PlayerAnalysisPage } from "./player-analysis-page";
import { TrainingAnalysisPage } from "./training-analysis-page";
import { TeamComparisonPage } from "./team-comparison-page";
import { MatchComparisonPage } from "./match-comparison-page";
import { TournamentAnalysisPage } from "./tournament-analysis-page";
import { SeasonAnalysisPage } from "./season-analysis-page";
import { ScoutingAnalysisPage } from "./scouting-analysis-page";

export type DashboardPageType =
  | "home"
  | "match"
  | "team"
  | "opponent"
  | "player"
  | "training"
  | "comparison"
  | "tournament"
  | "season"
  | "scouting";

export type DashboardPageKind = "single" | "comparison";

export type DashboardPageDescriptor = {
  type: DashboardPageType;
  label: string;
  kind: DashboardPageKind;
  component: ComponentType<any>;
};

export const DASHBOARD_PAGE_REGISTRY: Record<
  DashboardPageType,
  DashboardPageDescriptor
> = {
  home: {
    type: "home",
    label: "Home",
    kind: "single",
    component: DashboardHomePage,
  },
  match: {
    type: "match",
    label: "Match Analysis",
    kind: "single",
    component: MatchAnalysisPage,
  },
  team: {
    type: "team",
    label: "Team Analysis",
    kind: "single",
    component: TeamAnalysisPage,
  },
  opponent: {
    type: "opponent",
    label: "Opponent Analysis",
    kind: "single",
    component: OpponentAnalysisPage,
  },
  player: {
    type: "player",
    label: "Player Analysis",
    kind: "single",
    component: PlayerAnalysisPage,
  },
  training: {
    type: "training",
    label: "Training Analysis",
    kind: "single",
    component: TrainingAnalysisPage,
  },
  comparison: {
    type: "comparison",
    label: "Team Comparison",
    kind: "comparison",
    component: TeamComparisonPage,
  },
  tournament: {
    type: "tournament",
    label: "Tournament Analysis",
    kind: "single",
    component: TournamentAnalysisPage,
  },
  season: {
    type: "season",
    label: "Season Analysis",
    kind: "single",
    component: SeasonAnalysisPage,
  },
  scouting: {
    type: "scouting",
    label: "Scouting Analysis",
    kind: "single",
    component: ScoutingAnalysisPage,
  },
};

export const DASHBOARD_PAGE_ORDER: DashboardPageType[] = [
  "home",
  "match",
  "team",
  "opponent",
  "player",
  "training",
  "comparison",
  "tournament",
  "season",
  "scouting",
];

export function getDashboardPageDescriptor(
  type: DashboardPageType,
): DashboardPageDescriptor {
  return DASHBOARD_PAGE_REGISTRY[type];
}

export function getDashboardPageComponent(
  type: DashboardPageType,
): ComponentType<any> {
  return DASHBOARD_PAGE_REGISTRY[type].component;
}
