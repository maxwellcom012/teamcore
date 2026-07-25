// Central registry for match event verbs.
// Drives the palette (grouped), coordinate requirements, receiver requirement,
// outcome options, and keyboard hotkeys.

export type MatchEventType =
  | "pass"
  | "pass_key"
  | "cross"
  | "through_ball"
  | "long_ball"
  | "dribble"
  | "chance_created"
  | "shot"
  | "goal"
  | "assist"
  | "own_goal"
  | "penalty"
  | "tackle"
  | "interception"
  | "clearance"
  | "block"
  | "save"
  | "duel"
  | "aerial_duel"
  | "turnover_won"
  | "turnover_lost"
  | "foul_committed"
  | "foul_won"
  | "offside"
  | "yellow_card"
  | "red_card"
  | "second_yellow"
  | "goal_kick"
  | "throw_in"
  | "corner_won"
  | "corner_conceded"
  | "substitution_in"
  | "substitution_out"
  | "possession_start"
  | "possession_end"
  | "note";

export type MatchOutcome = "successful" | "unsuccessful" | "neutral";

export type EventCategory =
  | "passing"
  | "attacking"
  | "defensive"
  | "duels"
  | "set_pieces"
  | "discipline"
  | "other";

export interface EventDef {
  type: MatchEventType;
  label: string;
  category: EventCategory;
  hotkey?: string; // single character
  needsStart: boolean;
  needsEnd: boolean;
  needsReceiver: boolean;
  needsPlayer: boolean; // most events do; some (note, poss_*) don't
  outcomes: MatchOutcome[]; // allowed outcomes; first is default
  colorClass: string; // tailwind color hint for palette/timeline
}

const PASS: MatchOutcome[] = ["successful", "unsuccessful"];
const NEUTRAL_ONLY: MatchOutcome[] = ["neutral"];
const BOTH: MatchOutcome[] = ["successful", "unsuccessful", "neutral"];

export const EVENT_DEFS: EventDef[] = [
  // Passing
  {
    type: "pass",
    label: "Pass",
    category: "passing",
    hotkey: "p",
    needsStart: true,
    needsEnd: true,
    needsReceiver: true,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
  },
  {
    type: "pass_key",
    label: "Key Pass",
    category: "passing",
    hotkey: "k",
    needsStart: true,
    needsEnd: true,
    needsReceiver: true,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-blue-600/20 text-blue-800 dark:text-blue-200 border-blue-600/40",
  },
  {
    type: "cross",
    label: "Cross",
    category: "passing",
    hotkey: "c",
    needsStart: true,
    needsEnd: true,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  {
    type: "through_ball",
    label: "Through Ball",
    category: "passing",
    hotkey: "t",
    needsStart: true,
    needsEnd: true,
    needsReceiver: true,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  },
  {
    type: "long_ball",
    label: "Long Ball",
    category: "passing",
    hotkey: "l",
    needsStart: true,
    needsEnd: true,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  },

  // Attacking
  {
    type: "dribble",
    label: "Dribble",
    category: "attacking",
    hotkey: "d",
    needsStart: true,
    needsEnd: true,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  {
    type: "shot",
    label: "Shot",
    category: "attacking",
    hotkey: "s",
    needsStart: true,
    needsEnd: true,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: BOTH,
    colorClass: "bg-orange-500/20 text-orange-700 dark:text-orange-300 border-orange-500/40",
  },
  {
    type: "goal",
    label: "Goal",
    category: "attacking",
    hotkey: "g",
    needsStart: true,
    needsEnd: true,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border-emerald-500/50",
  },
  {
    type: "assist",
    label: "Assist",
    category: "attacking",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  {
    type: "chance_created",
    label: "Chance Created",
    category: "attacking",
    needsStart: true,
    needsEnd: true,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-300 border-yellow-500/30",
  },
  {
    type: "penalty",
    label: "Penalty",
    category: "attacking",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: BOTH,
    colorClass: "bg-orange-600/25 text-orange-800 dark:text-orange-200 border-orange-600/40",
  },
  {
    type: "own_goal",
    label: "Own Goal",
    category: "attacking",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
  },

  // Defensive
  {
    type: "tackle",
    label: "Tackle",
    category: "defensive",
    hotkey: "x",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
  },
  {
    type: "interception",
    label: "Interception",
    category: "defensive",
    hotkey: "i",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
  },
  {
    type: "clearance",
    label: "Clearance",
    category: "defensive",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
  },
  {
    type: "block",
    label: "Block",
    category: "defensive",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
  },
  {
    type: "save",
    label: "Save",
    category: "defensive",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  },

  // Duels & transitions
  {
    type: "duel",
    label: "Duel",
    category: "duels",
    hotkey: "u",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
  },
  {
    type: "aerial_duel",
    label: "Aerial Duel",
    category: "duels",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: PASS,
    colorClass: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
  },
  {
    type: "turnover_won",
    label: "Turnover Won",
    category: "duels",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-green-500/15 text-green-700 dark:text-green-300 border-green-500/30",
  },
  {
    type: "turnover_lost",
    label: "Turnover Lost",
    category: "duels",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },

  // Set pieces
  {
    type: "goal_kick",
    label: "Goal Kick",
    category: "set_pieces",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30",
  },
  {
    type: "throw_in",
    label: "Throw In",
    category: "set_pieces",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30",
  },
  {
    type: "corner_won",
    label: "Corner Won",
    category: "set_pieces",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30",
  },
  {
    type: "corner_conceded",
    label: "Corner Conceded",
    category: "set_pieces",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30",
  },
  {
    type: "foul_committed",
    label: "Foul Committed",
    category: "discipline",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30",
  },
  {
    type: "foul_won",
    label: "Foul Won",
    category: "discipline",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30",
  },
  {
    type: "offside",
    label: "Offside",
    category: "discipline",
    needsStart: true,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30",
  },

  // Discipline
  {
    type: "yellow_card",
    label: "Yellow Card",
    category: "discipline",
    hotkey: "y",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-yellow-400/25 text-yellow-800 dark:text-yellow-100 border-yellow-500/40",
  },
  {
    type: "second_yellow",
    label: "Second Yellow",
    category: "discipline",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-orange-500/25 text-orange-800 dark:text-orange-100 border-orange-500/40",
  },
  {
    type: "red_card",
    label: "Red Card",
    category: "discipline",
    hotkey: "r",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-red-500/30 text-red-800 dark:text-red-100 border-red-500/50",
  },

  // Substitutions / other
  {
    type: "substitution_in",
    label: "Sub In",
    category: "other",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
  },
  {
    type: "substitution_out",
    label: "Sub Out",
    category: "other",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: true,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
  },
  {
    type: "note",
    label: "Note",
    category: "other",
    hotkey: "n",
    needsStart: false,
    needsEnd: false,
    needsReceiver: false,
    needsPlayer: false,
    outcomes: NEUTRAL_ONLY,
    colorClass: "bg-slate-400/15 text-slate-700 dark:text-slate-300 border-slate-400/30",
  },
];

export const EVENT_DEF_MAP: Record<string, EventDef> = Object.fromEntries(
  EVENT_DEFS.map((d) => [d.type, d]),
);

export const EVENT_CATEGORIES: { key: EventCategory; label: string }[] = [
  { key: "passing", label: "Passing" },
  { key: "attacking", label: "Attacking" },
  { key: "defensive", label: "Defensive" },
  { key: "duels", label: "Duels & Transitions" },
  { key: "set_pieces", label: "Set Pieces" },
  { key: "discipline", label: "Discipline" },
  { key: "other", label: "Other" },
];

export function eventsByCategory() {
  const map = new Map<EventCategory, EventDef[]>();
  for (const c of EVENT_CATEGORIES) map.set(c.key, []);
  for (const d of EVENT_DEFS) map.get(d.category)!.push(d);
  return map;
}

// Possession phases (stored in match_possessions.metadata.phase)
export const POSSESSION_PHASES = [
  { key: "build_up", label: "Build Up", color: "#3b82f6" }, // blue
  { key: "progression", label: "Progression", color: "#8b5cf6" }, // violet
  { key: "final_third", label: "Final Third", color: "#f97316" }, // orange
  { key: "defensive", label: "Defensive", color: "#14b8a6" }, // teal
  { key: "transition_off", label: "Transition Off", color: "#eab308" }, // yellow
  { key: "transition_def", label: "Transition Def", color: "#ef4444" }, // red
  { key: "set_piece", label: "Set Piece", color: "#a3a3a3" }, // gray
] as const;

export type PossessionPhase = (typeof POSSESSION_PHASES)[number]["key"];
export const POSSESSION_PHASE_MAP: Record<string, { label: string; color: string }> =
  Object.fromEntries(POSSESSION_PHASES.map((p) => [p.key, { label: p.label, color: p.color }]));
