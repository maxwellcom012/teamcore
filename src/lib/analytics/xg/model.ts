// Team Core baseline location-based xG model — calculation.
//
// Pure and deterministic: one shot in, one xG value out, together with the
// model version and exactly which inputs were available. No UI component may
// hard-code an xG number; this module is the single source of truth.
//
// Coordinate contract: shots arrive on the stored/oriented 0–100 × 0–100 pitch
// where the attacking team shoots towards x = 100 and y = 50 is the centre.

import {
  GOAL_WIDTH_M,
  PENALTY_XG,
  PITCH_LENGTH_M,
  PITCH_WIDTH_M,
  XG_ADJUSTMENTS,
  XG_COEFFICIENTS,
  XG_MAX,
  XG_MIN,
  XG_MODEL_NAME,
  XG_MODEL_VERSION,
} from "./config";

/** Minimal shot description the model understands. All extras are optional. */
export interface ShotInput {
  /** Canonical event id — one xG value per event, keyed by this id. */
  id: string;
  event_type: string;
  outcome?: string | null;
  /** Oriented 0–100 coordinates. */
  x_start: number | null;
  y_start: number | null;
  x_end?: number | null;
  y_end?: number | null;
  /** Tagged attributes, when the analyst recorded them. */
  body_part?: string | null;
  set_piece?: string | null;
  shot_type?: string | null;
  tags?: string[] | null;
}

export type XgCompleteness =
  | "penalty"
  | "location_only"
  | "location_and_body_part"
  | "location_and_shot_type"
  | "location_body_part_and_shot_type"
  | "no_location";

export type XgConfidence = "high" | "medium" | "low" | "none";

export interface ShotXG {
  eventId: string;
  /** null when the shot has no usable location and is not a penalty. */
  xg: number | null;
  modelVersion: string;
  modelName: string;
  /** Which inputs the value was actually built from. */
  inputs: string[];
  completeness: XgCompleteness;
  confidence: XgConfidence;
  /** Geometry, for tooltips and validation. null for penalties/no location. */
  distanceM: number | null;
  angleDeg: number | null;
  isPenalty: boolean;
  /** Adjustments that were applied because the data supported them. */
  adjustments: string[];
}

const norm = (v: string | null | undefined) => (v ?? "").toLowerCase().trim();

function tagSet(shot: ShotInput): Set<string> {
  return new Set((shot.tags ?? []).map((t) => norm(t)));
}

export function isPenaltyShot(shot: ShotInput): boolean {
  if (shot.event_type === "penalty") return true;
  const sp = norm(shot.set_piece);
  if (sp === "penalty" || sp === "penalty_kick") return true;
  return tagSet(shot).has("penalty");
}

function isHeader(shot: ShotInput): boolean {
  const bp = norm(shot.body_part);
  if (bp.includes("head")) return true;
  return tagSet(shot).has("header") || norm(shot.shot_type).includes("head");
}

function isDirectFreeKick(shot: ShotInput): boolean {
  const sp = norm(shot.set_piece);
  if (sp === "free_kick" || sp === "direct_free_kick") return true;
  const tags = tagSet(shot);
  return tags.has("free_kick") || tags.has("direct_free_kick");
}

function hasOtherBodyPart(shot: ShotInput): boolean {
  const bp = norm(shot.body_part);
  return bp.length > 0 && !bp.includes("head") && !bp.includes("foot");
}

/** Distance in metres from the shot location to the centre of the goal. */
export function shotDistanceM(x: number, y: number): number {
  const dx = ((100 - x) / 100) * PITCH_LENGTH_M;
  const dy = ((y - 50) / 100) * PITCH_WIDTH_M;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Visible goal angle in radians (0 = no view of the goal mouth). */
export function shotAngleRad(x: number, y: number): number {
  const dx = Math.max(0.1, ((100 - x) / 100) * PITCH_LENGTH_M);
  const dy = Math.abs(((y - 50) / 100) * PITCH_WIDTH_M);
  const half = GOAL_WIDTH_M / 2;
  const a = Math.atan2(GOAL_WIDTH_M * dx, dx * dx + dy * dy - half * half);
  return a < 0 ? a + Math.PI : a;
}

const logistic = (z: number) => 1 / (1 + Math.exp(-z));
const clamp = (v: number) => Math.min(XG_MAX, Math.max(XG_MIN, v));

/**
 * The one and only xG entry point. Returns a value plus the provenance of that
 * value, so different model versions and data-completeness levels are never
 * silently compared as if they were identical.
 */
export function calculateShotXG(shot: ShotInput): ShotXG {
  const base: Omit<ShotXG, "xg" | "inputs" | "completeness" | "confidence"> = {
    eventId: shot.id,
    modelVersion: XG_MODEL_VERSION,
    modelName: XG_MODEL_NAME,
    distanceM: null,
    angleDeg: null,
    isPenalty: false,
    adjustments: [],
  };

  // 1. Penalties are handled separately with a documented fixed value.
  if (isPenaltyShot(shot)) {
    return {
      ...base,
      isPenalty: true,
      xg: PENALTY_XG,
      inputs: ["penalty_flag"],
      completeness: "penalty",
      confidence: "high",
    };
  }

  // 2. Without a location there is nothing honest to compute.
  if (shot.x_start == null || shot.y_start == null) {
    return {
      ...base,
      xg: null,
      inputs: [],
      completeness: "no_location",
      confidence: "none",
    };
  }

  const distanceM = shotDistanceM(shot.x_start, shot.y_start);
  const angleRad = shotAngleRad(shot.x_start, shot.y_start);
  const inputs = ["location"];
  const adjustments: string[] = [];

  let xg = clamp(
    logistic(
      XG_COEFFICIENTS.intercept +
        XG_COEFFICIENTS.distance * distanceM +
        XG_COEFFICIENTS.angle * angleRad,
    ),
  );

  // 3. Contextual adjustments — only for attributes that are really tagged.
  const bodyPartTagged = !!norm(shot.body_part);
  const shotTypeTagged = !!norm(shot.shot_type) || !!norm(shot.set_piece);

  if (isHeader(shot)) {
    xg *= XG_ADJUSTMENTS.header;
    adjustments.push("header");
  } else if (hasOtherBodyPart(shot)) {
    xg *= XG_ADJUSTMENTS.otherBodyPart;
    adjustments.push("other_body_part");
  }
  if (isDirectFreeKick(shot)) {
    xg *= XG_ADJUSTMENTS.directFreeKick;
    adjustments.push("direct_free_kick");
  }
  if (bodyPartTagged) inputs.push("body_part");
  if (shotTypeTagged) inputs.push("shot_type");
  if (shot.x_end != null && shot.y_end != null) inputs.push("end_location");

  const completeness: XgCompleteness =
    bodyPartTagged && shotTypeTagged
      ? "location_body_part_and_shot_type"
      : bodyPartTagged
        ? "location_and_body_part"
        : shotTypeTagged
          ? "location_and_shot_type"
          : "location_only";

  const confidence: XgConfidence =
    completeness === "location_only" ? "low" : "medium";

  return {
    ...base,
    xg: clamp(xg),
    inputs,
    completeness,
    confidence,
    distanceM: Math.round(distanceM * 10) / 10,
    angleDeg: Math.round(((angleRad * 180) / Math.PI) * 10) / 10,
    adjustments,
  };
}

/** Human label for a completeness level, used by tooltips and reports. */
export function completenessLabel(c: XgCompleteness): string {
  switch (c) {
    case "penalty":
      return "Penalty (fixed value)";
    case "location_only":
      return "Location only";
    case "location_and_body_part":
      return "Location + body part";
    case "location_and_shot_type":
      return "Location + shot type";
    case "location_body_part_and_shot_type":
      return "Location + body part + shot type";
    default:
      return "No location";
  }
}
