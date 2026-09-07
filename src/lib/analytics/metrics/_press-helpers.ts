// Pressing zone classifier. High / mid / low block is a function of where
// defensive actions occur — driven by Football Context's startThird.

import type { EventPair } from "../core/analytics-context";
import type { AnalyticsContext } from "../core/analytics-context";
import { isDefensiveActionPair } from "./_shape-helpers";
import { defensiveActionPairs as sharedDefensiveActionPairs } from "./_defensive-helpers";

export type PressZone = "high" | "mid" | "low";

export function pressZoneOf(p: EventPair): PressZone | null {
  const th = p.context.startThird;
  if (th === "attacking") return "high";
  if (th === "middle") return "mid";
  if (th === "defensive") return "low";
  return null;
}

export function defensiveActionPairs(ctx: AnalyticsContext): EventPair[] {
  return sharedDefensiveActionPairs(ctx);
}

export function isPressurePair(p: EventPair): boolean {
  return p.event.event_type === "pressure";
}
export function isCounterPressPair(p: EventPair): boolean {
  return p.event.event_type === "counter_press";
}
export function isPressingActionPair(p: EventPair): boolean {
  return isDefensiveActionPair(p) || isPressurePair(p) || isCounterPressPair(p);
}
export function pressingActionPairs(ctx: AnalyticsContext): EventPair[] {
  return ctx.pairs.filter(isPressingActionPair);
}
