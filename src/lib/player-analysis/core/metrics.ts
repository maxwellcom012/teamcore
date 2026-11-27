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

import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import {
  isFailureOutcome,
  isShotAttempt as classifyShotAttempt,
  isSuccessOutcome,
  isShotOnTarget as classifyShotOnTarget,
  isGoalEvent as classifyGoalEvent,
  isShotOutcomeKnown,
} from "@/lib/matches/outcome-classification";
import type { AnalysisEvent, MetricContext, MetricDefinition } from "./types";

export const FINAL_THIRD_X = 200 / 3;
export const BOX_X = 83.5;
export const BOX_Y_MIN = 21;
export const BOX_Y_MAX = 79;
/** @deprecated legacy horizontal threshold; use isProgressivePass. */
export const PROGRESSIVE_GAIN = 15;
/** International (Wyscout/Opta-style) progressive pass rule. */
export const PROGRESSIVE_OWN_ZONE_X = 35;
export const PROGRESSIVE_GOAL_REDUCTION = 0.25;
const goalDistM = (x: number, y: number) => Math.hypot((100 - x) * 1.05, (50 - y) * 0.68);
/**
 * Canonical progressive pass test (normalized coords, our team attacks right):
 * excluded when start and end are both inside our first 35%; otherwise the pass
 * must cut the distance to the opponent goal by >= 25%, or end inside the box.
 * Missing y is treated as the centre line. Caller decides success scope.
 */
export function isProgressivePass(xs: number, ys: number | null | undefined, xe: number, ye: number | null | undefined): boolean {
  if (xs < PROGRESSIVE_OWN_ZONE_X && xe < PROGRESSIVE_OWN_ZONE_X) return false;
  const y0 = ys ?? 50, y1 = ye ?? 50;
  if (xe <= xs) return false;
  if (xe >= BOX_X && y1 >= BOX_Y_MIN && y1 <= BOX_Y_MAX && !(xs >= BOX_X && y0 >= BOX_Y_MIN && y0 <= BOX_Y_MAX)) return true;
  const d0 = goalDistM(xs, y0);
  return d0 > 0 && goalDistM(xe, y1) <= d0 * (1 - PROGRESSIVE_GOAL_REDUCTION);
}
/**
 * Canonical progressive carry test: same international rule as passes
 * (exclude carries inside our first 35%, >= 25% closer to goal or box entry).
 * Caller decides success scope.
 */
export function isProgressiveCarry(xs: number, ys: number | null | undefined, xe: number, ye: number | null | undefined): boolean {
  return isProgressivePass(xs, ys, xe, ye);
}
export const FORWARD_GAIN = 2;

// ---------------------------------------------------------------------------
// EVENT TAXONOMY (documented, enforced — no double counting)
//
// Pass family = pass | pass_key | cross | through_ball | long_ball. These are
// mutually exclusive stored types today, so pass attempts are their union.
// Attempts are counted over the CANONICAL event id (`parent_event_id ?? id`),
// so if the tagging system ever stores an action as a parent pass plus
// attribute/child rows (key pass, cross, through ball, long ball), the
// underlying pass is still counted exactly once.
//
// Key Pass / Cross / Through Ball / Long Ball are reported independently as
// SUBSETS of the pass family — never added on top of pass attempts.
//
// Progressive / Forward / Final-Third passes are derived spatial ATTRIBUTES of
// the same pass rows; they overlap the type breakdown by design.
//
// Pass Accuracy = successful / decided attempts (decided = successful +
// unsuccessful). "attempts = successful + unsuccessful" is a property of the
// current data, not an assumption of the engine: neutral or untagged passes
// simply reduce the denominator and, above a documented share, mark the metric
// unreliable (see ./taxonomy.ts).
// ---------------------------------------------------------------------------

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
// Success/failure always come from the shared classification layer.
const ok = (e: AnalysisEvent) => isSuccessOutcome(e);
const bad = (e: AnalysisEvent) => isFailureOutcome(e);

/** Canonical action id: a child/attribute row folds into its parent action. */
export const canonicalId = (e: AnalysisEvent) => e.parent_event_id ?? e.id;

function count(ctx: MetricContext, pred: (e: AnalysisEvent) => boolean): number {
  let n = 0;
  for (const e of ctx.events) if (pred(e)) n++;
  return n;
}

/**
 * Matching events de-duplicated on the canonical action id. When several rows
 * share a parent, the row carrying a decided outcome represents the action.
 */
function dedupe(ctx: MetricContext, pred: (e: AnalysisEvent) => boolean): AnalysisEvent[] {
  const byId = new Map<string, AnalysisEvent>();
  for (const e of ctx.events) {
    if (!pred(e)) continue;
    const key = canonicalId(e);
    const kept = byId.get(key);
    if (!kept) byId.set(key, e);
    else if (!ok(kept) && !bad(kept) && (ok(e) || bad(e))) byId.set(key, e);
  }
  return [...byId.values()];
}

/** De-duplicated count of pass-family attempts matching an extra predicate. */
function passCount(ctx: MetricContext, extra?: (e: AnalysisEvent) => boolean): number {
  return dedupe(ctx, (e) => isPass(e) && (extra ? extra(e) : true)).length;
}

/** successful / (successful + unsuccessful) as a percentage, null when 0/0. */
function successRate(
  ctx: MetricContext,
  pred: (e: AnalysisEvent) => boolean,
  deduped = false,
): number | null {
  const list = deduped ? dedupe(ctx, pred) : ctx.events.filter(pred);
  let good = 0;
  let poor = 0;
  for (const e of list) {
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

// Shot semantics come from the configured outcome taxonomy — never from a
// generic "successful" reading (see lib/matches/outcome-classification.ts).
const isShotAttempt = (e: AnalysisEvent) => classifyShotAttempt(e);
/** Shots always come from the shared resolver: a goal is a shot result, not
 *  an extra shot, so paired rows count once. */
const resolvedShots = (ctx: MetricContext) =>
  resolveShotAttempts(ctx.events.filter(isShotAttempt));

/** A shot that reached the target: a goal, or an explicitly on-target attempt. */
const isOnTarget = (e: AnalysisEvent) => classifyShotOnTarget(e);

/** Shots whose recorded result carries a verified football meaning. */
const isKnownShot = (e: AnalysisEvent) => isShotOutcomeKnown(e);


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
    label: "Pass Attempts",
    section: "passing",
    kind: "count",
    referenceMax: 60,
    description:
      "All pass-family attempts (pass, key pass, cross, through ball, long ball), de-duplicated per action.",
    compute: (ctx) => passCount(ctx),
  },
  {
    id: "successful_passes",
    label: "Successful Passes",
    section: "passing",
    kind: "count",
    referenceMax: 55,
    compute: (ctx) => passCount(ctx, ok),
  },
  {
    id: "unsuccessful_passes",
    label: "Unsuccessful Passes",
    section: "passing",
    kind: "count",
    lowerIsBetter: true,
    referenceMax: 12,
    compute: (ctx) => passCount(ctx, bad),
  },
  {
    id: "pass_accuracy",
    label: "Pass Accuracy",
    section: "passing",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    minSample: 30,
    ratio: { family: "pass", mode: "outcome", attempt: isPass },
    description: "Successful passes / decided pass attempts.",
    compute: (ctx) => successRate(ctx, isPass, true),
  },

  {
    id: "progressive_passes",
    label: "Progressive Passes",
    section: "passing",
    kind: "count",
    referenceMax: 10,
    description: "Successful pass (not starting and ending in our first 35%) that moves the ball at least 25% closer to the opponent goal, or enters the box.",
    compute: (ctx) =>
      passCount(
        ctx,
        (e) =>
          ok(e) &&
          e.x_start != null &&
          e.x_end != null &&
          isProgressivePass(e.x_start, e.y_start, e.x_end, e.y_end),
      ),
  },
  {
    id: "forward_passes",
    label: "Forward Passes",
    section: "passing",
    kind: "count",
    referenceMax: 30,
    compute: (ctx) =>
      passCount(
        ctx,
        (e) => e.x_start != null && e.x_end != null && e.x_end > e.x_start + FORWARD_GAIN,
      ),
  },
  {
    id: "final_third_passes",
    label: "Final Third Passes",
    section: "passing",
    kind: "count",
    referenceMax: 15,
    description: "Pass ending in the final third (x >= 66.67).",
    compute: (ctx) => passCount(ctx, (e) => e.x_end != null && e.x_end >= FINAL_THIRD_X),
  },
  {
    id: "key_passes",
    label: "Key Passes",
    section: "passing",
    kind: "count",
    referenceMax: 3,
    description: "Subset of pass attempts — not added on top of them.",
    compute: (ctx) => passCount(ctx, (e) => isType(e, "pass_key")),
  },
  {
    id: "through_balls",
    label: "Through Balls",
    section: "passing",
    kind: "count",
    referenceMax: 4,
    description: "Subset of pass attempts.",
    compute: (ctx) => passCount(ctx, (e) => isType(e, "through_ball")),
  },
  {
    id: "crosses",
    label: "Crosses",
    section: "passing",
    kind: "count",
    referenceMax: 8,
    description: "Subset of pass attempts.",
    compute: (ctx) => passCount(ctx, (e) => isType(e, "cross")),
  },
  {
    id: "cross_accuracy",
    label: "Cross Accuracy",
    section: "passing",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    minSample: 8,
    ratio: { family: "cross", mode: "outcome", attempt: (e) => isType(e, "cross") },
    compute: (ctx) => successRate(ctx, (e) => isType(e, "cross"), true),
  },
  {
    id: "long_balls",
    label: "Long Balls",
    section: "passing",
    kind: "count",
    referenceMax: 10,
    description: "Subset of pass attempts.",
    compute: (ctx) => passCount(ctx, (e) => isType(e, "long_ball")),
  },
  {
    id: "long_ball_accuracy",
    label: "Long Ball Accuracy",
    section: "passing",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    minSample: 8,
    ratio: { family: "long_ball", mode: "outcome", attempt: (e) => isType(e, "long_ball") },
    compute: (ctx) => successRate(ctx, (e) => isType(e, "long_ball"), true),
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
    compute: (ctx) => count(ctx, (e) => classifyGoalEvent(e)),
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
    compute: (ctx) => resolvedShots(ctx).length,
  },
  {
    id: "shots_on_target",
    label: "Shots On Target",
    section: "attacking",
    kind: "count",
    referenceMax: 3,
    description: "Goals plus shots explicitly tagged on target. A count.",
    compute: (ctx) => count(ctx, isOnTarget),
  },
  {
    id: "shot_accuracy",
    label: "Shot Accuracy",
    section: "attacking",
    kind: "percent",
    unit: "%",
    referenceMax: 100,
    minSample: 5,
    description:
      "Shots on target / shots with a known result. Legacy or unclassified shot results are excluded from the denominator instead of being guessed.",
    ratio: {
      family: "shot",
      mode: "share",
      attempt: isKnownShot,
      numerator: isOnTarget,
    },
    compute: (ctx) => {
      const known = count(ctx, isKnownShot);
      if (known === 0) return null;
      return (count(ctx, isOnTarget) / known) * 100;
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
    minSample: 8,
    ratio: { family: "dribble", mode: "outcome", attempt: (e) => isType(e, "dribble") },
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
    minSample: 8,
    ratio: { family: "tackle", mode: "outcome", attempt: (e) => isType(e, "tackle") },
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
    description:
      "Umbrella ball-regain metric: turnovers won + interceptions + successful tackles. Never placed on a radar together with its components (tackles / interceptions / turnovers won).",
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
    minSample: 10,
    ratio: {
      family: "duel",
      mode: "outcome",
      attempt: (e) => isType(e, "duel") || isType(e, "aerial_duel"),
    },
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
    minSample: 8,
    ratio: {
      family: "aerial_duel",
      mode: "outcome",
      attempt: (e) => isType(e, "aerial_duel"),
    },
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
    id: "free_kicks",
    label: "Free Kicks Taken",
    section: "other",
    kind: "count",
    referenceMax: 6,
    description: "Tagged free-kick restarts taken by this player.",
    compute: (ctx) => count(ctx, (e) => isType(e, "free_kick")),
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
