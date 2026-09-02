// Team Core baseline location-based xG model — configuration.
//
// This is NOT an externally trained model. Every coefficient below is an
// explicit, documented club setting of the "Team Core baseline location-based
// xG model", fitted to the shape of public shot-conversion curves (distance
// and visible goal angle) and tuned to stay conservative.
//
// Anything that is not reliably tagged in Team Core is NOT used. Adjustments
// apply only when the corresponding attribute actually exists on the event.

export const XG_MODEL_VERSION = "teamcore-baseline-loc-1.0.0";
export const XG_MODEL_NAME = "Team Core baseline location-based xG model";

/** Pitch dimensions used to convert stored 0–100 coordinates into metres. */
export const PITCH_LENGTH_M = 105;
export const PITCH_WIDTH_M = 68;
/** Goal mouth width in metres. */
export const GOAL_WIDTH_M = 7.32;

/**
 * Logistic coefficients: logit(xG) = intercept + distance*distanceM + angle*angleRad
 * Open play, location only.
 */
export const XG_COEFFICIENTS = {
  intercept: -0.9,
  distance: -0.11,
  angle: 1.6,
} as const;

/**
 * Fixed penalty xG. Penalties never use distance/angle logic — a penalty is a
 * standardised shot, so it carries a single documented conversion value.
 */
export const PENALTY_XG = 0.79;

/**
 * Multiplicative adjustments applied ONLY when the attribute is tagged.
 * Absent tags leave the location-based value untouched.
 */
export const XG_ADJUSTMENTS = {
  /** Headers convert worse than foot shots from the same place. */
  header: 0.62,
  /** Direct free kicks: a wall and a set goalkeeper. */
  directFreeKick: 0.42,
  /** Other body parts (e.g. explicitly tagged "other"). */
  otherBodyPart: 0.75,
} as const;

/** Hard bounds — xG is a probability and can never leave [0, 1]. */
export const XG_MIN = 0;
export const XG_MAX = 0.99;
