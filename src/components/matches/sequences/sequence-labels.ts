// Display labels for the Sequence Workspace. Presentation only — the engine's
// enum values are the contract; these are just human-readable renderings.

import type {
  SequenceConfidence,
  SequenceEndReason,
  SequenceOutcome,
  SequenceStartReason,
  SequenceType,
} from "@/lib/sequences";

export const SEQUENCE_TYPE_LABEL: Record<SequenceType, string> = {
  build_up: "Build-up",
  gk_build_up: "GK Build-up",
  restart_build_up: "Restart Build-up",
  midfield_progression: "Midfield Progression",
  final_third_attack: "Final-Third Attack",
  direct_attack: "Direct Attack",
  transition_to_attack: "Transition to Attack",
  regain_to_attack: "Regain to Attack",
  long_possession: "Long Possession",
  unclassified: "Unclassified",
};

export const SEQUENCE_OUTCOME_LABEL: Record<SequenceOutcome, string> = {
  goal: "Goal",
  shot_on_target: "Shot on Target",
  shot: "Shot",
  box_entry: "Box Entry",
  final_third_entry: "Final-Third Entry",
  progression: "Progression",
  retained: "Retained",
  stopped: "Stopped",
  turnover: "Turnover",
  unsuccessful_final_action: "Unsuccessful Final Action",
  offside: "Offside",
  foul: "Foul",
};

export const START_REASON_LABEL: Record<SequenceStartReason, string> = {
  turnover_won: "Turnover Won",
  interception: "Interception",
  tackle_won: "Tackle Won",
  save: "Save",
  claim: "Claim",
  goal_kick: "Goal Kick",
  throw_in: "Throw-in",
  corner_won: "Corner Won",
  foul_won: "Foul Won",
  unknown: "Unknown (not tagged)",
};

export const END_REASON_LABEL: Record<SequenceEndReason, string> = {
  turnover_lost: "Possession Lost",
  unsuccessful_action: "Unsuccessful Action",
  shot: "Shot",
  goal: "Goal",
  penalty: "Penalty",
  offside: "Offside",
  foul_committed: "Foul Committed",
  corner_conceded: "Corner Conceded",
  period_end: "Period End",
  restart_by_us: "Restart by Us (not a tagged loss)",
  ambiguous_transition: "Ambiguous Transition",
  possession_gap: "Tagging Gap (not a tagged loss)",
};

export const CONFIDENCE_LABEL: Record<SequenceConfidence, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
  insufficient_data: "Insufficient data",
};

export const PERIOD_LABEL: Record<string, string> = {
  first_half: "1st half",
  second_half: "2nd half",
  extra_time_first: "ET 1",
  extra_time_second: "ET 2",
  penalties: "Penalties",
};
