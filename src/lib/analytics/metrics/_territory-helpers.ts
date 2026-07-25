// Territory & field-control predicates. All classifications come from the
// Football Context layer (endThird / endHalf / distanceToGoal). No metric
// re-derives geometry.

import type { AnalyticsContext, EventPair } from "../core/analytics-context";

export interface ThirdCounts {
  defensive: number;
  middle: number;
  attacking: number;
  total: number;
}

export function countByEndThird(ctx: AnalyticsContext): ThirdCounts {
  let d = 0,
    m = 0,
    a = 0,
    t = 0;
  for (const p of ctx.pairs) {
    const th = p.context.endThird;
    if (!th) continue;
    t++;
    if (th === "defensive") d++;
    else if (th === "middle") m++;
    else if (th === "attacking") a++;
  }
  return { defensive: d, middle: m, attacking: a, total: t };
}

export function endInOpponentHalf(p: EventPair): boolean {
  return p.context.endHalf === "opponent";
}

export function endInFinalThird(p: EventPair): boolean {
  return p.context.endThird === "attacking";
}

// Y coordinate in normalized frame = height toward opponent goal (0..100).
export function startY(p: EventPair): number | null {
  return p.context.start?.y ?? null;
}
export function endY(p: EventPair): number | null {
  return p.context.end?.y ?? null;
}
export function startX(p: EventPair): number | null {
  return p.context.start?.x ?? null;
}
