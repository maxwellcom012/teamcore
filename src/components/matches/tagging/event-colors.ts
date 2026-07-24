// Per-category color language for the visualization overlay.
// One color per broad tactical family so a coach can read the pitch at a glance.
// Values are inline hex on the SVG rather than Tailwind classes because SVG
// stroke/fill must be a paint value, and the palette follows the same hue
// language already used by the event palette / timeline chips.

import type { EventCategory, MatchOutcome } from "@/lib/matches/event-schema";

export const CATEGORY_COLOR: Record<EventCategory, string> = {
  passing: "#3b82f6",     // blue
  attacking: "#f97316",   // orange
  defensive: "#14b8a6",   // teal
  duels: "#a855f7",       // purple
  set_pieces: "#84cc16",  // lime
  discipline: "#eab308",  // yellow
  other: "#94a3b8",       // slate
};

// Outcome tints (applied on top of the category color).
export const OUTCOME_COLOR: Record<MatchOutcome, string> = {
  successful: "#22c55e",   // green — completed
  unsuccessful: "#ef4444", // red — failed
  neutral: "#f59e0b",      // amber — informational
};

// Overrides for events that carry a distinct visual meaning regardless of
// category (goal always green, ball-loss always red, etc.).
export const EVENT_COLOR_OVERRIDE: Record<string, string> = {
  goal: "#22c55e",
  own_goal: "#ef4444",
  shot: "#f97316",
  save: "#8b5cf6",
  turnover_won: "#22c55e",
  turnover_lost: "#ef4444",
  interception: "#14b8a6",
  recovery: "#22c55e",
  clearance: "#0ea5e9",
  yellow_card: "#eab308",
  red_card: "#ef4444",
  second_yellow: "#f97316",
};

export function eventColor(eventType: string, category: EventCategory, outcome?: MatchOutcome): string {
  if (EVENT_COLOR_OVERRIDE[eventType]) return EVENT_COLOR_OVERRIDE[eventType];
  if (outcome && outcome !== "neutral") return OUTCOME_COLOR[outcome];
  return CATEGORY_COLOR[category];
}
