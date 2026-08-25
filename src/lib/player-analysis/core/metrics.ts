// Player Analysis — derived metric definitions.
//
// Every metric is computed from existing `match_events` rows where the player
// is the primary actor (`player_id`). Coordinates are already oriented so our
// team always attacks to the right (see ./orient.ts), and are expressed on the
// stored 0–100 × 0–100 pitch.
//
// Deterministic spatial definitions used below (documented, never AI-derived):
//   * Final third        : x >= 66.67
//   * Penalty box        : x >= 83.5 and 21 <= y <= 79 (matches the drawn box)
//   * Forward pass       : x_end > x_start + 2
//   * Progressive pass   : successful pass-family event gaining >= 15 pitch
//                          units upfield (x_end - x_start >= 15)
//
// Metrics that cannot be derived from the stored data are intentionally absent
// (notably xG / xA: the columns exist but are empty for every tagged event).

import type { AnalysisEvent, MetricContext, MetricDefinition } from "./types";

export const FINAL_THIRD_X = 200 / 3;
export const BOX_X = 83.5;
export const BOX_Y_MIN = 21;
export const BOX_Y_MAX = 79;
export const PROGRESSIVE_GAIN = 15;
export const FORWARD_GAIN = 2;

const PASS_TYPES = new Set(["pass", "pass_key", "cross", "through_ball", "long_ball"]);

/** Events that never represent a touch of the ball by the player. */
const NON_TOUCH = new Set([
  "foul_won",
  "foul_committed",
  "offside",
  "substitution_in",
  "substitution_out",
  "possession_start",
  "possession_end",
  "corner_won",
  "corner_conceded",
  "conceded_goal",
  "note",
]);

const DEFENSIVE_ACTIONS = new Set(["tackle", "interception", "clearance", "block"]);

// ---------- helpers ----------

const isType = (e: AnalysisEvent, t: string) => e.event_type === t;
const ok = (e: AnalysisEvent) => e.outcome === "successful";
const bad = (e: AnalysisEvent) => e.outcome === "unsuccessful";

function count(ctx: MetricContext, pred: (e: AnalysisEvent) => boolean): number {
  let n = 0;
  for (const e of ctx.events) if (pred(e)) n++;
  return n;
}

/** successful / (successful + unsuccessful) as a percentage, null when 0/0. */
function successRate(
  ctx: MetricContext,
  pred: (e: AnalysisEvent) => boolean,
): number | null {
  let good = 0;
  let poor = 0;
  for (const e of ctx.events) {
    if (!pred(e)) continue;
    if (ok(e)) good++;
    else if (bad(e)) poor++;
  }
  const decided = good + poor;
  return decided === 0 ? null : (good / decided) * 100;
}

const isPass = (e: AnalysisEvent) => PASS_TYPES.has(e.event_type);

function touchPoint(e: AnalysisEvent): { x: number; y: number } | null {
  if (e.x_end != null && e.y_end != null) return { x: e.x_end, y: e.y_end };
  if (e.x_start != null && e.y_start != null) return { x: e.x_start, y: e.y_start };
  return null;
}

function inBox(p: { x: number; y: number } | null): boolean {
  return !!p && p.x >= BOX_X && p.y >= BOX_Y_MIN && p.y <= BOX_Y_MAX;
}

const isShotAttempt = (e: AnalysisEvent) =>
  isType(e, "shot") || isType(e, "goal") || isType(e, "penalty");

// ---------- definitions ----------

export const METRICS: MetricDefinition[] = [
  // ---------------- Participation ----------------
  {
    id: "matches",
    label: "Matches",
    section: "participation",
    kind: "value",
    compute: (ctx) => ctx.participations.length,
  },
  {
    id: "starts",
    label: "Starts",
    section: "participation",
    kind: "value",
    compute: (ctx) => ctx.participations.filter((p) => p.is_starter).length,
  },
  {
    id: "minutes",
    label: "Minutes",
    section: "participation",
    kind: "value",
    unit: "min",
    compute: (ctx) => ctx.minutes,
  },
  {
    id: "minutes_per_match",
    label: "Minutes / Match",
    section: "participation",
    kind: "value",
    unit: "min",
    compute: (ctx) =>
      ctx.participations.length === 0 ? null : ctx.minutes / ctx.participations.length,
  },
  {
    id: "touches",
    label: "Touches",
    section: "participation",
    kind: "count",
    referenceMax: 80,
    compute: (ctx) => count(ctx, (e) => !NON_TOUCH.has(e.event_type)),
  },

  // ---------------- Passing & Creation ----------------
  {
    id: "total_passes",
    label: "Total Passes",
    section: "passing",
    kind: "count",
    referenceMax: 60,
    compute: (ctx) => count(ctx, isPass),
  },
  {
    id: "successful_passes",
    label: "Successful Passes",
    section: "passing",
    kind: "count",
    referenceMax: 55,
    compute: (ctx) => count(ctx, (e) => isPass(e) && ok(e)),
  },
  {
    id: "unsuccessful_passes",
    label: "Unsuccessful Passes",
    section: "passing",
    kind: "count",
    lowerIsBetter: true,
    referenceMax: 12,
    compute: (ctx) => count(ctx, (e) => isPass(e) && bad(e)),
  },
  {
    id: "pass_accuracy",
    label: "Pass Accuracy",
    section: "passing",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    compute: (ctx) => successRate(ctx, isPass),
  },
  {
    id: "progressive_passes",
    label: "Progressive Passes",
    section: "passing",
    kind: "count",
    referenceMax: 10,
    description: "Successful pass gaining at least 15 pitch units upfield.",
    compute: (ctx) =>
      count(
        ctx,
        (e) =>
          isPass(e) &&
          ok(e) &&
          e.x_start != null &&
          e.x_end != null &&
          e.x_end - e.x_start >= PROGRESSIVE_GAIN,
      ),
  },
  {
    id: "forward_passes",
    label: "Forward Passes",
    section: "passing",
    kind: "count",
    referenceMax: 30,
    compute: (ctx) =>
      count(
        ctx,
        (e) =>
          isPass(e) &&
          e.x_start != null &&
          e.x_end != null &&
          e.x_end > e.x_start + FORWARD_GAIN,
      ),
  },
  {
    id: "final_third_passes",
    label: "Final Third Passes",
    section: "passing",
    kind: "count",
    referenceMax: 15,
    description: "Pass ending in the final third (x >= 66.67).",
    compute: (ctx) =>
      count(ctx, (e) => isPass(e) && e.x_end != null && e.x_end >= FINAL_THIRD_X),
  },
  {
    id: "key_passes",
    label: "Key Passes",
    section: "passing",
    kind: "count",
    referenceMax: 3,
    compute: (ctx) => count(ctx, (e) => isType(e, "pass_key")),
  },
  {
    id: "through_balls",
    label: "Through Balls",
    section: "passing",
    kind: "count",
    referenceMax: 4,
    compute: (ctx) => count(ctx, (e) => isType(e, "through_ball")),
  },
  {
    id: "crosses",
    label: "Crosses",
    section: "passing",
    kind: "count",
    referenceMax: 8,
    compute: (ctx) => count(ctx, (e) => isType(e, "cross")),
  },
  {
    id: "cross_accuracy",
    label: "Cross Accuracy",
    section: "passing",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    compute: (ctx) => successRate(ctx, (e) => isType(e, "cross")),
  },
  {
    id: "long_balls",
    label: "Long Balls",
    section: "passing",
    kind: "count",
    referenceMax: 10,
    compute: (ctx) => count(ctx, (e) => isType(e, "long_ball")),
  },
  {
    id: "long_ball_accuracy",
    label: "Long Ball Accuracy",
    section: "passing",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    compute: (ctx) => successRate(ctx, (e) => isType(e, "long_ball")),
  },
  {
    id: "chances_created",
    label: "Chances Created",
    section: "passing",
    kind: "count",
    referenceMax: 3,
    description: "Chance created + assist events.",
    compute: (ctx) =>
      count(ctx, (e) => isType(e, "chance_created") || isType(e, "assist")),
  },

  // ---------------- Attacking ----------------
  {
    id: "goals",
    label: "Goals",
    section: "attacking",
    kind: "count",
    referenceMax: 1,
    compute: (ctx) => count(ctx, (e) => isType(e, "goal")),
  },
  {
    id: "assists",
    label: "Assists",
    section: "attacking",
    kind: "count",
    referenceMax: 1,
    compute: (ctx) => count(ctx, (e) => isType(e, "assist")),
  },
  {
    id: "shots",
    label: "Shots",
    section: "attacking",
    kind: "count",
    referenceMax: 5,
    compute: (ctx) => count(ctx, isShotAttempt),
  },
  {
    id: "shots_on_target_pct",
    label: "Shots On Target",
    section: "attacking",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    description: "Shots with a successful outcome plus goals, over all attempts.",
    compute: (ctx) => {
      const attempts = count(ctx, isShotAttempt);
      if (attempts === 0) return null;
      const onTarget = count(
        ctx,
        (e) => isType(e, "goal") || (isShotAttempt(e) && ok(e)),
      );
      return (onTarget / attempts) * 100;
    },
  },
  {
    id: "dribbles",
    label: "Dribbles",
    section: "attacking",
    kind: "count",
    referenceMax: 6,
    compute: (ctx) => count(ctx, (e) => isType(e, "dribble")),
  },
  {
    id: "successful_dribbles",
    label: "Successful Dribbles",
    section: "attacking",
    kind: "count",
    referenceMax: 4,
    compute: (ctx) => count(ctx, (e) => isType(e, "dribble") && ok(e)),
  },
  {
    id: "dribble_success",
    label: "Dribble Success",
    section: "attacking",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    compute: (ctx) => successRate(ctx, (e) => isType(e, "dribble")),
  },
  {
    id: "box_touches",
    label: "Box Touches",
    section: "attacking",
    kind: "count",
    referenceMax: 8,
    description: "Touches whose action point lies inside the opponent penalty box.",
    compute: (ctx) =>
      count(ctx, (e) => !NON_TOUCH.has(e.event_type) && inBox(touchPoint(e))),
  },
  {
    id: "final_third_entries",
    label: "Final Third Entries",
    section: "attacking",
    kind: "count",
    referenceMax: 12,
    description: "Actions starting outside and ending inside the final third.",
    compute: (ctx) =>
      count(
        ctx,
        (e) =>
          e.x_start != null &&
          e.x_end != null &&
          e.x_start < FINAL_THIRD_X &&
          e.x_end >= FINAL_THIRD_X,
      ),
  },

  // ---------------- Defensive ----------------
  {
    id: "defensive_actions",
    label: "Defensive Actions",
    section: "defensive",
    kind: "count",
    referenceMax: 12,
    compute: (ctx) => count(ctx, (e) => DEFENSIVE_ACTIONS.has(e.event_type)),
  },
  {
    id: "tackles",
    label: "Tackles",
    section: "defensive",
    kind: "count",
    referenceMax: 5,
    compute: (ctx) => count(ctx, (e) => isType(e, "tackle")),
  },
  {
    id: "tackle_success",
    label: "Tackle Success",
    section: "defensive",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    compute: (ctx) => successRate(ctx, (e) => isType(e, "tackle")),
  },
  {
    id: "interceptions",
    label: "Interceptions",
    section: "defensive",
    kind: "count",
    referenceMax: 8,
    compute: (ctx) => count(ctx, (e) => isType(e, "interception")),
  },
  {
    id: "clearances",
    label: "Clearances",
    section: "defensive",
    kind: "count",
    referenceMax: 8,
    compute: (ctx) => count(ctx, (e) => isType(e, "clearance")),
  },
  {
    id: "blocks",
    label: "Blocks",
    section: "defensive",
    kind: "count",
    referenceMax: 3,
    compute: (ctx) => count(ctx, (e) => isType(e, "block")),
  },
  {
    id: "saves",
    label: "Saves",
    section: "defensive",
    kind: "count",
    referenceMax: 6,
    compute: (ctx) => count(ctx, (e) => isType(e, "save")),
  },
  {
    id: "possession_won",
    label: "Possession Won",
    section: "defensive",
    kind: "count",
    referenceMax: 10,
    description: "Turnovers won plus interceptions and successful tackles.",
    compute: (ctx) =>
      count(
        ctx,
        (e) =>
          isType(e, "turnover_won") ||
          isType(e, "interception") ||
          (isType(e, "tackle") && ok(e)),
      ),
  },

  // ---------------- Duels ----------------
  {
    id: "duels",
    label: "Duels",
    section: "duels",
    kind: "count",
    referenceMax: 10,
    compute: (ctx) => count(ctx, (e) => isType(e, "duel") || isType(e, "aerial_duel")),
  },
  {
    id: "duel_success",
    label: "Duel Success",
    section: "duels",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    compute: (ctx) =>
      successRate(ctx, (e) => isType(e, "duel") || isType(e, "aerial_duel")),
  },
  {
    id: "aerial_duels",
    label: "Aerial Duels",
    section: "duels",
    kind: "count",
    referenceMax: 8,
    compute: (ctx) => count(ctx, (e) => isType(e, "aerial_duel")),
  },
  {
    id: "aerial_duels_won",
    label: "Aerial Duels Won",
    section: "duels",
    kind: "count",
    referenceMax: 6,
    compute: (ctx) => count(ctx, (e) => isType(e, "aerial_duel") && ok(e)),
  },
  {
    id: "aerial_duel_success",
    label: "Aerial Duel Success",
    section: "duels",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    compute: (ctx) => successRate(ctx, (e) => isType(e, "aerial_duel")),
  },
  {
    id: "ground_duels",
    label: "Ground Duels",
    section: "duels",
    kind: "count",
    referenceMax: 8,
    compute: (ctx) => count(ctx, (e) => isType(e, "duel")),
  },

  // ---------------- Ball Security ----------------
  {
    id: "turnovers_won",
    label: "Turnovers Won",
    section: "security",
    kind: "count",
    referenceMax: 8,
    compute: (ctx) => count(ctx, (e) => isType(e, "turnover_won")),
  },
  {
    id: "turnovers_lost",
    label: "Turnovers Lost",
    section: "security",
    kind: "count",
    lowerIsBetter: true,
    referenceMax: 12,
    compute: (ctx) => count(ctx, (e) => isType(e, "turnover_lost")),
  },
  {
    id: "turnover_balance",
    label: "Turnover Balance",
    section: "security",
    kind: "value",
    referenceMax: 6,
    description: "Turnovers won minus turnovers lost.",
    compute: (ctx) =>
      count(ctx, (e) => isType(e, "turnover_won")) -
      count(ctx, (e) => isType(e, "turnover_lost")),
  },

  // ---------------- Other ----------------
  {
    id: "fouls_committed",
    label: "Fouls Committed",
    section: "other",
    kind: "count",
    lowerIsBetter: true,
    referenceMax: 4,
    compute: (ctx) => count(ctx, (e) => isType(e, "foul_committed")),
  },
  {
    id: "fouls_won",
    label: "Fouls Won",
    section: "other",
    kind: "count",
    referenceMax: 4,
    compute: (ctx) => count(ctx, (e) => isType(e, "foul_won")),
  },
  {
    id: "offsides",
    label: "Offsides",
    section: "other",
    kind: "count",
    lowerIsBetter: true,
    referenceMax: 3,
    compute: (ctx) => count(ctx, (e) => isType(e, "offside")),
  },
  {
    id: "corners_won",
    label: "Corners Won",
    section: "other",
    kind: "count",
    referenceMax: 6,
    compute: (ctx) => count(ctx, (e) => isType(e, "corner_won")),
  },
  {
    id: "corners_conceded",
    label: "Corners Conceded",
    section: "other",
    kind: "count",
    lowerIsBetter: true,
    referenceMax: 6,
    compute: (ctx) => count(ctx, (e) => isType(e, "corner_conceded")),
  },
  {
    id: "goal_kicks",
    label: "Goal Kicks",
    section: "other",
    kind: "count",
    referenceMax: 10,
    compute: (ctx) => count(ctx, (e) => isType(e, "goal_kick")),
  },
  {
    id: "throw_ins",
    label: "Throw Ins",
    section: "other",
    kind: "count",
    referenceMax: 10,
    compute: (ctx) => count(ctx, (e) => isType(e, "throw_in")),
  },
  {
    id: "penalties",
    label: "Penalties",
    section: "other",
    kind: "count",
    referenceMax: 1,
    compute: (ctx) => count(ctx, (e) => isType(e, "penalty")),
  },
  {
    id: "own_goals",
    label: "Own Goals",
    section: "other",
    kind: "count",
    lowerIsBetter: true,
    referenceMax: 1,
    compute: (ctx) => count(ctx, (e) => isType(e, "own_goal")),
  },
  {
    id: "goals_conceded",
    label: "Goals Conceded",
    section: "other",
    kind: "count",
    lowerIsBetter: true,
    referenceMax: 3,
    description: "Conceded-goal events attributed to this player.",
    compute: (ctx) => count(ctx, (e) => isType(e, "conceded_goal")),
  },
];

const BY_ID = new Map(METRICS.map((m) => [m.id, m]));

export function getMetric(id: string): MetricDefinition | undefined {
  return BY_ID.get(id);
}

export function metricsInSection(section: string): MetricDefinition[] {
  return METRICS.filter((m) => m.section === section);
}
