// Live Game Analysis taxonomy — a standalone tactical observation module.
// It shares nothing with `match_events` / the Matches workspace.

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
  | "progressed_zone_2"
  | "progression"
  | "final_third_entry"
  | "box_entry"
  | "chance"
  | "shot"
  | "goal"
  | "lost_possession"
  | "opponent_interception"
  | "press_broke_build_up"
  | "regain"
  | "forced_turnover"
  | "forced_long_ball"
  | "forced_backward_pass"
  | "blocked_progression"
  | "prevented_progression"
  | "opponent_escaped"
  | "opponent_progression"
  | "opponent_broke_line"
  | "opponent_entry"
  | "opponent_final_third_entry"
  | "opponent_box_entry"
  | "second_ball_won"
  | "second_ball_lost"
  | "neutral";

export type LiveChannel =
  | "left_wide"
  | "left_half_space"
  | "central"
  | "right_half_space"
  | "right_wide";

export type LivePeriod = "pre_match" | "first_half" | "half_time" | "second_half" | "full_time";

export type LiveTimingAction = "start" | "end" | "pause" | "resume";

export type LiveSessionStatus = "setup" | "live" | "half_time" | "completed";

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

/** Types tagged as a multi-step sequence rather than a single event. */
export const SEQUENCE_TYPES: LiveEventType[] = ["build_up", "high_build_up"];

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
  progressed_zone_2: "Progressed to Zone 2",
  progression: "Progression",
  final_third_entry: "Reached Final Third",
  box_entry: "Entered Box",
  chance: "Created Chance",
  shot: "Created Shot",
  goal: "Goal",
  lost_possession: "Lost Possession",
  opponent_interception: "Opponent Interception",
  press_broke_build_up: "Opponent Broke Build-Up",
  regain: "Regain",
  forced_turnover: "Forced Turnover",
  forced_long_ball: "Forced Long Ball",
  forced_backward_pass: "Forced Backward Pass",
  blocked_progression: "Blocked Progression",
  prevented_progression: "Prevented Progression",
  opponent_escaped: "Opponent Escaped",
  opponent_progression: "Opponent Progressed",
  opponent_broke_line: "Opponent Broke Line",
  opponent_entry: "Opponent Entry",
  opponent_final_third_entry: "Opponent Final-Third Entry",
  opponent_box_entry: "Opponent Box Entry",
  second_ball_won: "Second Ball Won",
  second_ball_lost: "Second Ball Lost",
  neutral: "Neutral",
};

export const CHANNEL_LABELS: Record<LiveChannel, string> = {
  left_wide: "Left Wide",
  left_half_space: "Left Half-Space",
  central: "Central",
  right_half_space: "Right Half-Space",
  right_wide: "Right Wide",
};

export const CHANNELS: LiveChannel[] = [
  "left_wide",
  "left_half_space",
  "central",
  "right_half_space",
  "right_wide",
];

/** Outcome that finishes a build-up sequence. */
export const SEQUENCE_OUTCOMES: LiveOutcome[] = [
  "progressed_zone_2",
  "final_third_entry",
  "box_entry",
  "chance",
  "shot",
  "goal",
  "lost_possession",
  "opponent_interception",
  "press_broke_build_up",
];

/** Compact, fast outcome lists per event type. */
export const OUTCOMES_BY_TYPE: Record<LiveEventType, LiveOutcome[]> = {
  build_up: SEQUENCE_OUTCOMES,
  high_build_up: SEQUENCE_OUTCOMES,
  attacking_transition: [
    "progression",
    "final_third_entry",
    "box_entry",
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
    "opponent_escaped",
    "opponent_progression",
    "chance",
    "shot",
    "goal",
  ],
  mid_block: [
    "regain",
    "forced_turnover",
    "forced_backward_pass",
    "blocked_progression",
    "opponent_progression",
    "opponent_entry",
    "chance",
    "shot",
    "goal",
  ],
  low_block: [
    "regain",
    "prevented_progression",
    "forced_backward_pass",
    "opponent_broke_line",
    "opponent_entry",
    "opponent_box_entry",
    "chance",
    "shot",
    "goal",
  ],
  direct_ball: [
    "second_ball_won",
    "second_ball_lost",
    "final_third_entry",
    "box_entry",
    "regain",
    "lost_possession",
    "neutral",
  ],
  second_ball: [
    "second_ball_won",
    "second_ball_lost",
    "regain",
    "progression",
    "lost_possession",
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

export const PERIOD_LABELS: Record<LivePeriod, string> = {
  pre_match: "Pre-match",
  first_half: "1st Half",
  half_time: "Half-time",
  second_half: "2nd Half",
  full_time: "Full-time",
};

export function canStartPeriod(current: LivePeriod, target: LivePeriod): boolean {
  if (target === "first_half") return current === "pre_match";
  if (target === "second_half") return current === "half_time";
  return false;
}

/** Tagging is only allowed while a half is actually running. */
export function canTag(period: LivePeriod): boolean {
  return period === "first_half" || period === "second_half";
}

export type LiveEventRow = {
  id: string;
  session_id: string;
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
  linked_event_id: string | null;
  note: string | null;
  client_event_id: string | null;
  created_at: string;
};

/**
 * One step of a build-up = one pass.
 * `player_id` at (x, y) played it; `receiver_player_id` received it at
 * (x_end, y_end). Legacy rows (tagged before pass-by-pass tagging) have no
 * receiver/end point — readers then chain step i → step i+1.
 */
export type LiveSequenceStepRow = {
  id?: string;
  sequence_index: number;
  player_id: string | null;
  position_code: string | null;
  receiver_player_id?: string | null;
  receiver_position_code?: string | null;
  clock_ms: number;
  x: number;
  y: number;
  x_end?: number | null;
  y_end?: number | null;
  channel: LiveChannel | null;
};


export type LiveSequenceRow = {
  id: string;
  session_id: string;
  phase: LivePhase;
  event_type: LiveEventType;
  outcome: LiveOutcome | null;
  channel: LiveChannel | null;
  period: LivePeriod;
  clock_ms: number;
  minute: number;
  second: number;
  note: string | null;
  client_event_id: string | null;
  created_at: string;
  steps: LiveSequenceStepRow[];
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
