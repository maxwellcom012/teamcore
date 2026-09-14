// My Stats — coach-language grouping of the player's own metrics.
//
// Presentation only: every number still comes from the shared Player Analysis
// metric registry. This module decides WHICH metric ids appear under which
// heading, and that a goalkeeper reads a goalkeeping profile instead of an
// outfield one.

import type { MetricValue, PlayerAnalysis } from "@/lib/player-analysis";

export interface StatGroup {
  key: string;
  label: string;
  metricIds: readonly string[];
}

/** Ball-in-possession work: keeping, progressing and finishing attacks. */
export const IN_POSSESSION: readonly string[] = [
  "touches",
  "total_passes",
  "successful_passes",
  "pass_accuracy",
  "progressive_passes",
  "forward_passes",
  "final_third_passes",
  "final_third_entries",
  "key_passes",
  "through_balls",
  "crosses",
  "cross_accuracy",
  "long_balls",
  "long_ball_accuracy",
  "chances_created",
  "assists",
  "dribbles",
  "successful_dribbles",
  "dribble_success",
  "box_touches",
  "shots",
  "shots_on_target",
  "shot_accuracy",
  "goals",
  "offsides",
  "turnovers_lost",
] as const;

/** Work without the ball: winning it back and defending. */
export const OUT_OF_POSSESSION: readonly string[] = [
  "defensive_actions",
  "tackles",
  "tackle_success",
  "interceptions",
  "clearances",
  "blocks",
  "possession_won",
  "turnovers_won",
  "duels",
  "duel_success",
  "aerial_duels",
  "aerial_duels_won",
  "aerial_duel_success",
  "ground_duels",
  "fouls_committed",
  "fouls_won",
] as const;

/** Tagged restarts. */
export const SET_PIECES: readonly string[] = [
  "corners_won",
  "corners_conceded",
  "free_kicks",
  "throw_ins",
  "goal_kicks",
  "penalties",
] as const;

/** Goalkeeper actions (goalkeepers only). */
export const GOALKEEPING: readonly string[] = [
  "saves",
  "goals_conceded",
  "goal_kicks",
  "clearances",
  "defensive_actions",
  "own_goals",
] as const;

/** Goalkeeper distribution — the in-possession subset that applies to a keeper. */
export const GK_DISTRIBUTION: readonly string[] = [
  "touches",
  "total_passes",
  "successful_passes",
  "pass_accuracy",
  "long_balls",
  "long_ball_accuracy",
  "forward_passes",
  "progressive_passes",
  "turnovers_lost",
] as const;

export function isGoalkeeper(player: {
  position: string | null;
  templateId?: string;
}): boolean {
  return player.templateId === "goalkeeper" || (player.position ?? "").toUpperCase() === "GK";
}

/** Group definitions for one player, position-aware. */
export function groupsForPlayer(player: {
  position: string | null;
  templateId?: string;
}): StatGroup[] {
  if (isGoalkeeper(player)) {
    return [
      { key: "goalkeeping", label: "Goalkeeping", metricIds: GOALKEEPING },
      { key: "distribution", label: "Distribution (In Possession)", metricIds: GK_DISTRIBUTION },
      { key: "set_pieces", label: "Set Pieces", metricIds: SET_PIECES },
    ];
  }
  return [
    { key: "in_possession", label: "In Possession", metricIds: IN_POSSESSION },
    { key: "out_of_possession", label: "Out of Possession", metricIds: OUT_OF_POSSESSION },
    { key: "set_pieces", label: "Set Pieces", metricIds: SET_PIECES },
  ];
}

/**
 * Resolve the groups to actual metric values for this player. A metric with no
 * value at all is dropped so a young player's page is not a wall of dashes; a
 * group with no values left is dropped too.
 */
export function buildStatGroups(
  player: PlayerAnalysis,
): Array<StatGroup & { values: MetricValue[] }> {
  const out: Array<StatGroup & { values: MetricValue[] }> = [];
  for (const g of groupsForPlayer(player)) {
    const values = g.metricIds
      .map((id) => player.metrics[id])
      .filter((m): m is MetricValue => !!m && m.raw != null);
    if (values.length > 0) out.push({ ...g, values });
  }
  return out;
}
