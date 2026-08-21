// Attacking-direction normalization for the Visualization Center.
//
// Events are tagged on the raw video canvas, so the side our team attacks
// depends on how the match was filmed and which half it is. Every map assumes
// one convention ("we always attack to the right"), so periods where we
// attacked left are mirrored here, at the presentation boundary only — the
// stored event model never changes.
//
// Direction resolution order:
//   1. the analyst's stored per-period setting on the match, when present
//   2. auto-detection from the events of that period (shots, then passes)
//   3. the opposite of the sibling half (halves always swap)
//   4. "right" (no mirroring) when genuinely undecidable

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export type AttackDirection = "left" | "right";

/** e.g. { first_half: "left", second_half: "right" } */
export type AttackDirectionMap = Partial<Record<string, AttackDirection>>;

export const ORIENTED_PERIODS = [
  "first_half",
  "second_half",
  "extra_time_first",
  "extra_time_second",
] as const;

const SIBLING: Record<string, string> = {
  first_half: "second_half",
  second_half: "first_half",
  extra_time_first: "extra_time_second",
  extra_time_second: "extra_time_first",
};

const FINISH_TYPES = new Set(["shot", "goal", "chance_created", "penalty"]);
const PASS_TYPES = new Set(["pass", "pass_key", "cross", "through_ball", "long_ball", "dribble"]);

function isOwn(e: OverlayEvent): boolean {
  const side = (e as unknown as { side?: string | null }).side;
  return side !== "opponent";
}

/** Detect the direction of a single period from its own events. */
function detectDirection(events: readonly OverlayEvent[]): AttackDirection | null {
  // 1. Finishing points: shots land in the half we attack.
  let sum = 0;
  let n = 0;
  for (const e of events) {
    if (!isOwn(e)) continue;
    if (!FINISH_TYPES.has(e.event_type)) continue;
    const x = e.x_end ?? e.x_start;
    if (x == null) continue;
    sum += x;
    n++;
  }
  if (n >= 2 || (n === 1 && (sum > 70 || sum < 30))) {
    return sum / n >= 50 ? "right" : "left";
  }

  // 2. Progressive pass vectors point toward the goal we attack.
  let dx = 0;
  let m = 0;
  for (const e of events) {
    if (!isOwn(e)) continue;
    if (!PASS_TYPES.has(e.event_type)) continue;
    if (e.x_start == null || e.x_end == null) continue;
    dx += e.x_end - e.x_start;
    m++;
  }
  if (m >= 5 && Math.abs(dx / m) >= 1) return dx > 0 ? "right" : "left";

  return null;
}

export type DirectionOrigin = "stored" | "auto";

export interface PeriodOrientation {
  direction: AttackDirection;
  origin: DirectionOrigin;
  mirror: boolean;
}

/** Sibling period of a half (halves always swap sides). */
export function siblingPeriod(period: string): string | undefined {
  return SIBLING[period];
}

/**
 * Per-period direction with its origin: the analyst's stored value, or a value
 * derived from the events themselves.
 */
export function resolveOrientationDetail(
  events: readonly OverlayEvent[],
  stored?: AttackDirectionMap | null,
): Map<string, PeriodOrientation> {
  const byPeriod = new Map<string, OverlayEvent[]>();
  for (const e of events) {
    if (!e.period) continue;
    const list = byPeriod.get(e.period);
    if (list) list.push(e);
    else byPeriod.set(e.period, [e]);
  }

  const periods = new Set<string>([...ORIENTED_PERIODS, ...byPeriod.keys()]);
  const direction = new Map<string, AttackDirection | null>();
  const origin = new Map<string, DirectionOrigin>();

  for (const p of periods) {
    const fromStore = stored?.[p];
    if (fromStore === "left" || fromStore === "right") {
      direction.set(p, fromStore);
      origin.set(p, "stored");
      continue;
    }
    origin.set(p, "auto");
    direction.set(p, detectDirection(byPeriod.get(p) ?? []));
  }

  // Fall back to the sibling half — halves always swap sides.
  for (const p of periods) {
    if (direction.get(p)) continue;
    const sib = SIBLING[p] ? direction.get(SIBLING[p]!) : null;
    if (sib) direction.set(p, sib === "left" ? "right" : "left");
  }

  const out = new Map<string, PeriodOrientation>();
  for (const p of periods) {
    const dir = direction.get(p) ?? "right";
    out.set(p, { direction: dir, origin: origin.get(p) ?? "auto", mirror: dir === "left" });
  }
  return out;
}

/**
 * Which periods must be mirrored so that our team always attacks right.
 * Returns a map of period -> mirror flag.
 */
export function resolveOrientation(
  events: readonly OverlayEvent[],
  stored?: AttackDirectionMap | null,
): Map<string, boolean> {
  const detail = resolveOrientationDetail(events, stored);
  const out = new Map<string, boolean>();
  for (const [p, d] of detail) out.set(p, d.mirror);
  return out;
}


function mirror(v: number | null | undefined): number | null | undefined {
  return v == null ? v : 100 - v;
}

function flip(e: OverlayEvent): OverlayEvent {
  return {
    ...e,
    x_start: mirror(e.x_start),
    y_start: mirror(e.y_start),
    x_end: mirror(e.x_end),
    y_end: mirror(e.y_end),
  };
}

export function orientEvent(e: OverlayEvent, mirrored: ReadonlyMap<string, boolean>): OverlayEvent {
  if (!e.period || !mirrored.get(e.period)) return e;
  return flip(e);
}

/** Same events, all in the "attacking to the right" frame. */
export function orientEvents(
  events: readonly OverlayEvent[],
  stored?: AttackDirectionMap | null,
): OverlayEvent[] {
  const mirrored = resolveOrientation(events, stored);
  return events.map((e) => orientEvent(e, mirrored));
}
