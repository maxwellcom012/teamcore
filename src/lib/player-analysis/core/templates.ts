// Player Analysis — position templates.
//
// Each template lists exactly 8 radar metrics that are meaningful for the role.
// The radar always plots NORMALIZED 0–100 scores (see ./normalize.ts); the raw
// values stay in the statistics tables.
//
// Radar rules enforced here:
//  1. POSITIVE ONLY — no `lowerIsBetter` metric (turnovers lost, fouls) is ever
//     an axis. Those stay in the detailed tables where they belong.
//  2. COUNT AXES ARE SCORED PER 90 — a count axis is fine, a raw season total
//     is not. The normalizer always compares counts per 90.
//  3. NO UMBRELLA + COMPONENT OVERLAP — `possession_won` (turnovers won +
//     interceptions + successful tackles) never shares a template with
//     `tackles`, `interceptions` or `turnovers_won`. Use either the umbrella or
//     its components, never both, so one behaviour cannot occupy three axes.
//
// Key statistics (the 6–8 numbers shown next to the radar) are declared per
// template too, so a centre back's card leads with clearances and a striker's
// with shots. Key statistics may include negative metrics.


export type TemplateId =
  | "goalkeeper"
  | "center_back"
  | "full_back"
  | "defensive_midfielder"
  | "central_midfielder"
  | "attacking_midfielder"
  | "winger"
  | "striker"
  | "generic";

export interface PositionTemplate {
  id: TemplateId;
  label: string;
  /** Exactly 8 radar metric ids. */
  radar: string[];
  /** 6–8 headline metric ids for the "Key Statistics" panel. */
  key: string[];
  /** Positions (players.primary_position / participation.position) matched. */
  positions: string[];
}

export const TEMPLATES: PositionTemplate[] = [
  {
    id: "goalkeeper",
    label: "Goalkeeper",
    positions: ["GK"],
    // Components (no umbrella): saves / clearances / defensive actions are
    // distinct GK actions; no possession_won axis here.
    radar: [
      "saves",
      "pass_accuracy",
      "long_ball_accuracy",
      "long_balls",
      "clearances",
      "goal_kicks",
      "defensive_actions",
      "total_passes",
    ],
    key: [
      "saves",
      "goals_conceded",
      "pass_accuracy",
      "long_balls",
      "long_ball_accuracy",
      "clearances",
      "turnovers_lost",
    ],
  },
  {
    id: "center_back",
    label: "Center Back",
    positions: ["CB", "SW", "DF"],
    // Umbrella form: possession_won is used, so tackles/interceptions/
    // turnovers_won are deliberately absent from the radar.
    radar: [
      "pass_accuracy",
      "progressive_passes",
      "forward_passes",
      "clearances",
      "blocks",
      "aerial_duel_success",
      "duel_success",
      "possession_won",
    ],
    key: [
      "pass_accuracy",
      "progressive_passes",
      "interceptions",
      "clearances",
      "blocks",
      "aerial_duel_success",
      "possession_won",
      "turnovers_lost",
    ],
  },
  {
    id: "full_back",
    label: "Full Back",
    positions: ["RB", "LB", "RWB", "LWB"],
    // Component form: tackles + interceptions, no possession_won.
    radar: [
      "pass_accuracy",
      "progressive_passes",
      "final_third_passes",
      "crosses",
      "cross_accuracy",
      "tackles",
      "interceptions",
      "duel_success",
    ],
    key: [
      "pass_accuracy",
      "crosses",
      "cross_accuracy",
      "progressive_passes",
      "tackles",
      "interceptions",
      "duel_success",
      "turnovers_lost",
    ],
  },
  {
    id: "defensive_midfielder",
    label: "Defensive Midfielder",
    positions: ["CDM", "DM"],
    // Component form: tackles + interceptions, no possession_won.
    radar: [
      "pass_accuracy",
      "total_passes",
      "progressive_passes",
      "final_third_passes",
      "interceptions",
      "tackles",
      "duel_success",
      "aerial_duel_success",
    ],
    key: [
      "pass_accuracy",
      "total_passes",
      "progressive_passes",
      "interceptions",
      "tackles",
      "possession_won",
      "duel_success",
      "turnovers_lost",
    ],
  },
  {
    id: "central_midfielder",
    label: "Central Midfielder",
    positions: ["CM", "MF", "LM", "RM"],
    // Umbrella form: possession_won only.
    radar: [
      "pass_accuracy",
      "progressive_passes",
      "final_third_passes",
      "key_passes",
      "chances_created",
      "defensive_actions",
      "possession_won",
      "duel_success",
    ],
    key: [
      "pass_accuracy",
      "total_passes",
      "progressive_passes",
      "final_third_passes",
      "key_passes",
      "defensive_actions",
      "turnovers_won",
      "turnovers_lost",
    ],
  },
  {
    id: "attacking_midfielder",
    label: "Attacking Midfielder",
    positions: ["CAM", "AM"],
    radar: [
      "key_passes",
      "chances_created",
      "through_balls",
      "shots",
      "goals",
      "successful_dribbles",
      "pass_accuracy",
      "box_touches",
    ],
    key: [
      "goals",
      "assists",
      "chances_created",
      "key_passes",
      "shots",
      "successful_dribbles",
      "pass_accuracy",
      "box_touches",
    ],
  },
  {
    id: "winger",
    label: "Winger",
    positions: ["LW", "RW"],
    radar: [
      "goals",
      "shots",
      "chances_created",
      "crosses",
      "successful_dribbles",
      "dribble_success",
      "box_touches",
      "final_third_passes",
    ],
    key: [
      "goals",
      "assists",
      "shots",
      "chances_created",
      "crosses",
      "successful_dribbles",
      "dribble_success",
      "box_touches",
    ],
  },
  {
    id: "striker",
    label: "Striker",
    positions: ["ST", "CF", "SS", "FW"],
    // shots_on_target is a COUNT axis (scored per 90); shot_accuracy is the
    // separate ratio axis.
    radar: [
      "goals",
      "shots",
      "shots_on_target",
      "shot_accuracy",
      "box_touches",
      "chances_created",
      "aerial_duel_success",
      "successful_dribbles",
    ],
    key: [
      "goals",
      "shots",
      "shots_on_target",
      "shot_accuracy",
      "box_touches",
      "assists",
      "aerial_duel_success",
      "turnovers_lost",
    ],
  },
  {
    id: "generic",
    label: "Outfield (generic)",
    positions: [],
    // Umbrella form: possession_won only.
    radar: [
      "pass_accuracy",
      "progressive_passes",
      "final_third_passes",
      "shots",
      "chances_created",
      "defensive_actions",
      "duel_success",
      "possession_won",
    ],
    key: [
      "pass_accuracy",
      "total_passes",
      "progressive_passes",
      "shots",
      "chances_created",
      "defensive_actions",
      "possession_won",
      "turnovers_lost",
    ],
  },
];

const BY_POSITION = new Map<string, PositionTemplate>();
for (const t of TEMPLATES) for (const p of t.positions) BY_POSITION.set(p, t);

export function getTemplate(id: TemplateId): PositionTemplate {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[TEMPLATES.length - 1]!;
}

/** Resolve the template for a stored position code (e.g. "CB", "LW"). */
export function templateForPosition(position: string | null | undefined): PositionTemplate {

  if (!position) return getTemplate("generic");
  return BY_POSITION.get(position.trim().toUpperCase()) ?? getTemplate("generic");
}
