// Decides which visual language applies to each event.
// Pure data: no React, no calculations. The overlay component uses this
// mapping to memoize glyphs efficiently.

import { EVENT_DEF_MAP, type MatchOutcome } from "@/lib/matches/event-schema";
import { eventColor } from "./event-colors";
import { EVENT_ICONS } from "./event-icons";

export type GlyphKind =
  | "arrow_straight" // pass, pass_key
  | "arrow_curved" // cross, through_ball
  | "arrow_dashed" // long_ball
  | "arrow_dotted" // dribble
  | "arrow_shot" // shot (arrow + terminal marker)
  | "path_thin_dotted" // carry-like
  | "icon" // one-position event drawn as an icon
  | "marker"; // fallback dot

export interface GlyphSpec {
  kind: GlyphKind;
  color: string;
  strokeWidth: number;
  iconKey?: string; // key into EVENT_ICONS
  curvature?: number; // for curved arrows
}

const CURVED_TYPES = new Set(["cross", "through_ball"]);
const DASHED_TYPES = new Set(["long_ball"]);
const DOTTED_TYPES = new Set(["dribble"]);
const STRAIGHT_TYPES = new Set(["pass", "pass_key"]);
const SHOT_TYPES = new Set(["shot", "penalty"]);
const ICON_TYPES = new Set(Object.keys(EVENT_ICONS));

export function resolveGlyph(eventType: string, outcome?: string): GlyphSpec {
  const def = EVENT_DEF_MAP[eventType];
  const cat = def?.category ?? "other";
  const color = eventColor(eventType, cat, outcome as MatchOutcome | undefined);

  // Stroke weights are deliberately uniform and thin (broadcast/Wyscout style):
  // event families are distinguished by dash pattern, curvature and colour,
  // never by line thickness.
  if (eventType === "goal") {
    return { kind: "icon", color, strokeWidth: 0.5, iconKey: "goal" };
  }
  if (SHOT_TYPES.has(eventType)) {
    return { kind: "arrow_shot", color, strokeWidth: 0.5 };
  }
  if (CURVED_TYPES.has(eventType)) {
    return {
      kind: "arrow_curved",
      color,
      strokeWidth: 0.42,
      curvature: eventType === "cross" ? -12 : -6,
    };
  }
  if (DASHED_TYPES.has(eventType)) {
    return { kind: "arrow_dashed", color, strokeWidth: 0.42 };
  }
  if (DOTTED_TYPES.has(eventType)) {
    return { kind: "arrow_dotted", color, strokeWidth: 0.42 };
  }
  if (STRAIGHT_TYPES.has(eventType) || def?.needsEnd) {
    return { kind: "arrow_straight", color, strokeWidth: 0.42 };
  }
  if (ICON_TYPES.has(eventType)) {
    return { kind: "icon", color, strokeWidth: 0.5, iconKey: eventType };
  }
  return { kind: "marker", color, strokeWidth: 0.5 };
}
