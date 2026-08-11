// Live Game Analysis taxonomy — a completely separate domain from `match_events`.
// Pure data + helpers, safe to import from client and server.

export type LivePhase = "offensive" | "defensive";

export type LiveEventType =
  | "build_up"
  | "high_build_up"
  | "attacking_transition"
  | "box_entry"
  | "high_press"
  | "mid_block"
  | "low_block"
  | "direct_ball"
  | "second_ball";

export type LiveOutcome =
  // defensive tactical consequences
  | "regain"
  | "forced_turnover"
  | "forced_long_ball"
  | "forced_backward_pass"
  | "blocked_progression"
  | "opponent_escaped"
  | "opponent_progression"
  | "opponent_final_third_entry"
  | "opponent_box_entry"
  | "chance"
  | "shot"
  | "goal"
  // offensive consequences
  | "progression"
  | "final_third_entry"
  | "lost_possession"
  | "neutral";

export type LiveChannel =
  | "left_wide"
  | "left_half_space"
  | "central"
  | "right_half_space"
  | "right_wide";

export type LivePeriod =
  | "pre_match"
  | "first_half"
  | "half_time"
  | "second_half"
  | "full_time";

export type LiveTimingAction = "start" | "end" | "pause" | "resume";

export const OFFENSIVE_TYPES: LiveEventType[] = [
  "build_up",
  "high_build_up",
  "attacking_transition",
  "box_entry",
];

export const DEFENSIVE_TYPES: LiveEventType[] = [
  "high_press",
  "mid_block",
  "low_block",
  "direct_ball",
  "second_ball",
];

export const EVENT_TYPE_LABELS: Record<LiveEventType, string> = {
  build_up: "Build-Up",
  high_build_up: "High Build-Up",
  attacking_transition: "Attacking Transition",
  box_entry: "Box Entry",
  high_press: "High Press",
  mid_block: "Mid Block",
  low_block: "Low Block",
  direct_ball: "Direct Ball",
  second_ball: "Second Ball",
};

export const OUTCOME_LABELS: Record<LiveOutcome, string> = {
  regain: "Regain",
  forced_turnover: "Forced turnover",
  forced_long_ball: "Forced long ball",
  forced_backward_pass: "Forced backward pass",
  blocked_progression: "Blocked progression",
  opponent_escaped: "Opponent escaped",
  opponent_progression: "Opponent progression",
  opponent_final_third_entry: "Opponent final-third entry",
  opponent_box_entry: "Opponent box entry",
  chance: "Chance",
  shot: "Shot",
  goal: "Goal",
  progression: "Progression",
  final_third_entry: "Final-third entry",
  lost_possession: "Lost possession",
  neutral: "Neutral",
};

export const CHANNEL_LABELS: Record<LiveChannel, string> = {
  left_wide: "Left wide",
  left_half_space: "Left half-space",
  central: "Central",
  right_half_space: "Right half-space",
  right_wide: "Right wide",
};

/** Outcomes offered per event type — defensive ones are tactical consequences. */
export const OUTCOMES_BY_TYPE: Record<LiveEventType, LiveOutcome[]> = {
  build_up: ["progression", "final_third_entry", "chance", "shot", "goal", "lost_possession"],
  high_build_up: [
    "progression",
    "final_third_entry",
    "chance",
    "shot",
    "goal",
    "lost_possession",
  ],
  attacking_transition: [
    "progression",
    "final_third_entry",
    "chance",
    "shot",
    "goal",
    "lost_possession",
  ],
  box_entry: ["chance", "shot", "goal", "neutral", "lost_possession"],
  high_press: [
    "regain",
    "forced_turnover",
    "forced_long_ball",
    "forced_backward_pass",
    "blocked_progression",
    "opponent_escaped",
    "opponent_progression",
    "opponent_final_third_entry",
    "opponent_box_entry",
    "chance",
    "shot",
    "goal",
  ],
  mid_block: [
    "regain",
    "forced_turnover",
    "forced_long_ball",
    "forced_backward_pass",
    "blocked_progression",
    "opponent_escaped",
    "opponent_progression",
    "opponent_final_third_entry",
    "opponent_box_entry",
    "chance",
    "shot",
    "goal",
  ],
  low_block: [
    "regain",
    "forced_turnover",
    "blocked_progression",
    "opponent_escaped",
    "opponent_progression",
    "opponent_box_entry",
    "chance",
    "shot",
    "goal",
  ],
  direct_ball: [
    "regain",
    "forced_turnover",
    "blocked_progression",
    "opponent_escaped",
    "opponent_progression",
    "opponent_final_third_entry",
    "opponent_box_entry",
    "chance",
    "shot",
    "goal",
  ],
  second_ball: [
    "regain",
    "forced_turnover",
    "blocked_progression",
    "opponent_escaped",
    "opponent_progression",
    "chance",
    "shot",
    "goal",
  ],
};

export function phaseOfType(t: LiveEventType): LivePhase {
  return OFFENSIVE_TYPES.includes(t) ? "offensive" : "defensive";
}

/** Channel from a pitch y coordinate (0 top … 100 bottom), 5 equal lanes. */
export function channelFromY(y: number): LiveChannel {
  if (y < 20) return "left_wide";
  if (y < 40) return "left_half_space";
  if (y < 60) return "central";
  if (y < 80) return "right_half_space";
  return "right_wide";
}

export function periodOffsetMinutes(period: LivePeriod): number {
  return period === "second_half" || period === "full_time" ? 45 : 0;
}

export function clockToMinuteSecond(
  clockMs: number,
  period: LivePeriod,
): { minute: number; second: number } {
  const totalSec = Math.max(0, Math.floor(clockMs / 1000));
  return {
    minute: periodOffsetMinutes(period) + Math.floor(totalSec / 60),
    second: totalSec % 60,
  };
}

export function formatClock(clockMs: number, period: LivePeriod): string {
  const { minute, second } = clockToMinuteSecond(clockMs, period);
  return `${minute}'${String(second).padStart(2, "0")}`;
}

/** Legal period transitions for the live clock. */
export const NEXT_PERIOD: Record<LivePeriod, LivePeriod | null> = {
  pre_match: "first_half",
  first_half: "half_time",
  half_time: "second_half",
  second_half: "full_time",
  full_time: null,
};

export function canStartPeriod(current: LivePeriod, target: LivePeriod): boolean {
  if (target === "first_half") return current === "pre_match";
  if (target === "second_half") return current === "half_time";
  return false;
}

export type LiveEventRow = {
  id: string;
  match_id: string;
  phase: LivePhase;
  event_type: LiveEventType;
  outcome: LiveOutcome | null;
  channel: LiveChannel | null;
  period: LivePeriod;
  clock_ms: number;
  minute: number;
  second: number;
  x: number;
  y: number;
  player_id: string | null;
  opponent_player_name: string | null;
  note: string | null;
  client_event_id: string | null;
  created_at: string;
};

export type LiveSetupPosition = {
  player_id: string | null;
  code: string;
  label: string;
  x: number;
  y: number;
};

export type LiveSetupChange = {
  clock_ms: number;
  period: LivePeriod;
  out_player_id: string | null;
  in_player_id: string | null;
  note: string | null;
};
