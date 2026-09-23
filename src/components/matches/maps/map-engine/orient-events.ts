// Attacking-direction normalization for the Visualization Center.
//
// Events are rendered in one analysis convention: our team attacks right.
//
// Newer tagging screens already save coordinates in that convention, even when
// the DISPLAY is flipped for a left-attacking half. Older records can still be
// raw video coordinates. The mirror decision therefore must come from the
// coordinates themselves when they contain enough evidence; the analyst's stored
// per-period direction remains the label/status fallback, not a blind transform.
//
// Mirror resolution order:
//   1. coordinate evidence from the events of that period (shots, then passes)
//   2. the opposite of the sibling half when the period itself has no evidence
//   3. the analyst's stored per-period setting as a legacy fallback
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
  /** Mirror along the length of the pitch (x -> 100 - x). */
  mirror: boolean;
  /**
   * Mirror across the width of the pitch (y -> 100 - y). Swapping ends between
   * halves is a 180 degree rotation, so the flanks swap as well. The tagging
   * pitch only mirrors the DISPLAY along x, which means a half tagged while we
   * attacked left keeps its y in the video frame: left back and right back end
   * up on opposite touchlines from the other half. Full-match maps must undo
   * that, otherwise average positions read mirrored.
   */
  mirrorY: boolean;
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
  const coordinateDirection = new Map<string, AttackDirection | null>();
  const origin = new Map<string, DirectionOrigin>();
  const mirror = new Map<string, boolean | null>();

  for (const p of periods) {
    const detected = detectDirection(byPeriod.get(p) ?? []);
    coordinateDirection.set(p, detected);
    mirror.set(p, detected == null ? null : detected === "left");

    const fromStore = stored?.[p];
    if (fromStore === "left" || fromStore === "right") {
      direction.set(p, fromStore);
      origin.set(p, "stored");
      continue;
    }
    origin.set(p, "auto");
    direction.set(p, detected);
  }

  // Display labels fall back to the sibling half — halves always swap sides.
  for (const p of periods) {
    if (direction.get(p)) continue;
    const sib = SIBLING[p] ? direction.get(SIBLING[p]!) : null;
    if (sib) direction.set(p, sib === "left" ? "right" : "left");
  }

  // Coordinate normalization falls back separately. This is deliberately not a
  // blind use of the stored setting: modern tags can have `stored.left` while
  // their saved coordinates already point to x=100. That was the cause of full-
  // match pass networks showing the two halves in opposite directions.
  for (const p of periods) {
    if (mirror.get(p) != null) continue;
    const sib = SIBLING[p] ? mirror.get(SIBLING[p]!) : null;
    if (sib != null) mirror.set(p, !sib);
  }
  for (const p of periods) {
    if (mirror.get(p) != null) continue;
    const fromStore = stored?.[p];
    mirror.set(p, fromStore === "left" ? true : false);
  }

  const out = new Map<string, PeriodOrientation>();
  for (const p of periods) {
    const dir = direction.get(p) ?? "right";
    out.set(p, {
      direction: dir,
      origin: origin.get(p) ?? "auto",
      mirror: mirror.get(p) ?? coordinateDirection.get(p) === "left",
      // Ends swapped in this half -> the flanks swapped too, so y must come
      // back into the "we attack right" frame even when x is already stored
      // normalized by the tagging pitch.
      mirrorY: (mirror.get(p) ?? false) || dir === "left",
    });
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

export interface PeriodFlip {
  x: boolean;
  y: boolean;
}

/** Per-period axis flips that bring every event into one attacking frame. */
export function resolveFlips(
  events: readonly OverlayEvent[],
  stored?: AttackDirectionMap | null,
): Map<string, PeriodFlip> {
  const detail = resolveOrientationDetail(events, stored);
  const out = new Map<string, PeriodFlip>();
  for (const [p, d] of detail) out.set(p, { x: d.mirror, y: d.mirrorY });
  return out;
}

function mirror(v: number | null | undefined): number | null | undefined {
  return v == null ? v : 100 - v;
}

function flip(e: OverlayEvent, axes: PeriodFlip): OverlayEvent {
  return {
    ...e,
    x_start: axes.x ? mirror(e.x_start) : e.x_start,
    y_start: axes.y ? mirror(e.y_start) : e.y_start,
    x_end: axes.x ? mirror(e.x_end) : e.x_end,
    y_end: axes.y ? mirror(e.y_end) : e.y_end,
  };
}

export function orientEvent(
  e: OverlayEvent,
  mirrored: ReadonlyMap<string, boolean | PeriodFlip>,
): OverlayEvent {
  if (!e.period) return e;
  const entry = mirrored.get(e.period);
  if (entry == null) return e;
  const axes: PeriodFlip = typeof entry === "boolean" ? { x: entry, y: entry } : entry;
  if (!axes.x && !axes.y) return e;
  return flip(e, axes);
}

/** Same events, all in the "attacking to the right" frame. */
export function orientEvents(
  events: readonly OverlayEvent[],
  stored?: AttackDirectionMap | null,
): OverlayEvent[] {
  const flips = resolveFlips(events, stored);
  return events.map((e) => orientEvent(e, flips));
}

