// Player Analysis — position templates.
//
// Each template lists exactly 8 radar metrics that are meaningful for the role.
// The radar always plots NORMALIZED 0–100 scores (see ./normalize.ts); the raw
// values stay in the statistics tables.
//
// Key statistics (the 6–8 numbers shown next to the radar) are declared per
// template too, so a centre back's card leads with clearances and a striker's
// with shots.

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
    radar: [
      "saves",
      "pass_accuracy",
      "long_ball_accuracy",
      "total_passes",
      "clearances",
      "goal_kicks",
      "defensive_actions",
      "turnovers_lost",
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
    radar: [
      "pass_accuracy",
      "progressive_passes",
      "interceptions",
      "clearances",
      "blocks",
      "aerial_duel_success",
      "possession_won",
      "turnovers_lost",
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
    radar: [
      "pass_accuracy",
      "progressive_passes",
      "final_third_passes",
      "crosses",
      "tackles",
      "interceptions",
      "duel_success",
      "turnovers_lost",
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
    radar: [
      "pass_accuracy",
      "total_passes",
      "progressive_passes",
      "interceptions",
      "tackles",
      "aerial_duel_success",
      "possession_won",
      "turnovers_lost",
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
    radar: [
      "pass_accuracy",
      "progressive_passes",
      "final_third_passes",
      "key_passes",
      "defensive_actions",
      "possession_won",
      "turnovers_won",
      "turnovers_lost",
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
    radar: [
      "goals",
      "shots",
      "shots_on_target_pct",
      "box_touches",
      "chances_created",
      "assists",
      "aerial_duel_success",
      "successful_dribbles",
    ],
    key: [
      "goals",
      "shots",
      "shots_on_target_pct",
      "box_touches",
      "assists",
      "chances_created",
      "aerial_duel_success",
      "turnovers_lost",
    ],
  },
  {
    id: "generic",
    label: "Outfield (generic)",
    positions: [],
    radar: [
      "pass_accuracy",
      "progressive_passes",
      "final_third_passes",
      "shots",
      "chances_created",
      "defensive_actions",
      "duel_success",
      "turnovers_lost",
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
