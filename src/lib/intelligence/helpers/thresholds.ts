// Central threshold table for the Football Intelligence Engine.
//
// Every rule reads thresholds from here — no thresholds are hardcoded in
// rule files. Tuning the engine is a single-file change.
//
// Convention:
//   *_LO  → boundary below which "low" identity applies
//   *_HI  → boundary above which "high" identity applies
//   *_MID → optional mid-band anchor for balanced identities
//
// Values are on the same 0..1 / raw scale as their source metric.

// ---- Possession identity ----
export const POSSESSION_PCT_HI = 0.58;
export const POSSESSION_PCT_LO = 0.42;
export const LONG_POSSESSION_PCT_HI = 0.35;   // share of long possessions
export const SHORT_POSSESSION_PCT_HI = 0.55;  // share of short possessions
export const PASSES_PER_POSSESSION_HI = 5.5;
export const PASSES_PER_POSSESSION_LO = 2.8;
export const POSSESSION_RETENTION_HI = 0.7;

// ---- Build-up identity ----
export const SHORT_BUILD_UP_PCT_HI = 0.55;
export const DIRECT_BUILD_UP_PCT_HI = 0.45;
export const MIXED_BUILD_UP_PCT_HI = 0.5;
export const CENTRAL_BUILD_UP_PCT_HI = 0.55;
export const WIDE_BUILD_UP_PCT_HI = 0.55;
export const DEFENSIVE_THIRD_EXIT_RATE_HI = 0.65;
export const DEFENSIVE_THIRD_EXIT_RATE_LO = 0.4;
export const GOALKEEPER_INVOLVEMENT_HI = 4.5; // per match

// ---- Progression identity ----
export const VERTICALITY_INDEX_HI = 0.55;
export const VERTICALITY_INDEX_LO = 0.35;
export const DIRECTNESS_INDEX_HI = 0.6;
export const DIRECTNESS_INDEX_LO = 0.35;
export const PROGRESSIVE_PASS_RATIO_HI = 0.18;
export const PROGRESSIVE_CARRY_RATIO_HI = 0.12;
export const BALL_PROGRESSION_BALANCE_WIDE = 0.15; // |value| > → imbalance

// ---- Attacking identity ----
export const WING_ATTACKS_PCT_HI = 0.55;
export const CENTRAL_ATTACKS_PCT_HI = 0.55;
export const LEFT_SIDE_BIAS = 0.4;   // left_side_usage - right_side_usage > 0.15 → bias
export const RIGHT_SIDE_BIAS = 0.4;
export const SIDE_BIAS_GAP = 0.15;
export const HALF_SPACE_USAGE_HI = 0.28;
export const CROSSING_FREQUENCY_HI = 0.15;   // crosses per possession-equivalent
export const THROUGH_BALL_FREQUENCY_HI = 0.08;
export const CUT_BACK_FREQUENCY_HI = 0.05;

// ---- Defensive identity ----
export const HIGH_PRESS_PCT_HI = 0.45;
export const MID_BLOCK_PCT_HI = 0.5;
export const LOW_BLOCK_PCT_HI = 0.45;
export const PRESSING_INTENSITY_HI = 0.55;
export const PRESSING_INTENSITY_LO = 0.3;
export const DEFENSIVE_AGGRESSION_HI = 0.55;
export const DEFENSIVE_LINE_HEIGHT_HI = 55;   // pitch y (0..100), our-goal at 0
export const DEFENSIVE_LINE_HEIGHT_LO = 35;

// ---- Transition identity ----
export const FAST_TRANSITION_PCT_HI = 0.5;
export const SLOW_TRANSITION_PCT_HI = 0.5;
export const COUNTER_ATTACK_FREQUENCY_HI = 0.06;
export const TRANSITION_DIRECTNESS_HI = 0.6;

// ---- Pressing identity ----
export const COUNTER_PRESS_PCT_HI = 0.3;

// ---- Chance profile ----
export const CROSS_CHANCES_HI = 0.35;         // share of chances from crosses
export const COMBINATION_CHANCES_HI = 0.45;
export const THROUGH_BALL_CHANCES_HI = 0.25;
export const COUNTER_ATTACK_CHANCES_HI = 0.25;
export const SET_PIECE_CHANCES_HI = 0.3;

// ---- Team-level territory ----
export const FIELD_TILT_HI = 0.6;
export const FIELD_TILT_LO = 0.4;

// ---- Confidence tuning ----
// Half-width used by helpers/confidence.ts when producing a smooth confidence
// score from a distance-to-threshold. Larger → more forgiving.
export const CONFIDENCE_SPAN_DEFAULT = 0.15;
export const CONFIDENCE_SPAN_TIGHT = 0.08;
export const CONFIDENCE_SPAN_WIDE = 0.25;
