// Progressive action = any progressive pass or progressive dribble/carry.
// FootballContext already flags per-event progression, so this just unions
// the two carriers of the ball.

import type { EventPair } from "../core/analytics-context";
import { isPassPair } from "./_helpers";

export function isCarryPair(p: EventPair): boolean {
  return p.event.event_type === "dribble";
}

export function isProgressiveActionPair(p: EventPair): boolean {
  if (!p.context.isProgressive) return false;
  return isPassPair(p) || isCarryPair(p);
}
