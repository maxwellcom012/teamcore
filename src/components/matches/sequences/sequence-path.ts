// Presentation model for the professional sequence path (Phase 7.5).
//
// PURE and read-only. It consumes the sequence member events exactly as the
// engine ordered them and exactly as they are stored — it never reorders,
// re-classifies, or invents a coordinate. Its only job is to turn the tagged
// positions into ONE ordered polyline plus numbered markers, and to state
// honestly where the tagging left a spatial gap.
//
// Frame: raw stored landscape coordinates on the normalized 0-100 scale,
// mirrored per period with the same verdict the Visualization Center maps use,
// so after mirroring our team always attacks toward x = 100.

import { OPP_PENALTY_AREA } from "@/lib/pitch-orientation";

/** Distance (in normalized 0-100 units) up to which two consecutive tagged
 *  positions are treated as the same point in the ball's journey. Above it the
 *  link is reported as a tagged gap instead of being drawn as a real path. */
export const PATH_JOIN_TOLERANCE = 12;

/** A direction arrow is drawn on every Nth drawn segment, not on every event. */
export const ARROW_EVERY = 3;

/** Attacking third boundary on the mirrored landscape frame. */
export const FINAL_THIRD_X = 200 / 3;

/** Opponent penalty area, transposed from the portrait geometry source. */
export const BOX = {
  xMin: OPP_PENALTY_AREA.yMin, // 84.3 along the length axis
  yMin: OPP_PENALTY_AREA.xMin, // 20.35 across the width axis
  yMax: OPP_PENALTY_AREA.xMax, // 79.65
};

export interface PathEvent {
  id: string;
  event_type: string;
  outcome?: string | null;
  player_id?: string | null;
  minute?: number | null;
  second?: number | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  video_start_ms?: number | null;
}

export interface PathPoint {
  x: number;
  y: number;
}

export type NodeEmphasis =
  | "sequence_start"
  | "final_third_entry"
  | "box_entry"
  | "shot"
  | "goal"
  | "terminal";

export interface SequencePathNode {
  key: string;
  eventId: string;
  /** 1-based marker number, one per event that has a usable position. */
  order: number;
  p: PathPoint;
  role: "start" | "end";
  emphasis: NodeEmphasis[];
}

export interface SequencePathSegment {
  key: string;
  /** The event this segment belongs to (the one it leads into). */
  eventId: string;
  from: PathPoint;
  to: PathPoint;
  /** action = inside one tagged action, join = continuous handover between two
   *  tagged actions, gap = the tagged positions are too far apart to connect. */
  kind: "action" | "join" | "gap";
  distance: number;
  /** Sparse direction arrows only. */
  arrow: boolean;
}

export interface SequencePathModel {
  nodes: SequencePathNode[];
  segments: SequencePathSegment[];
  start: PathPoint | null;
  terminal: SequencePathNode | null;
  /** Events that contributed at least one position. */
  eventsWithPosition: number;
  /** Events in the sequence that had no usable coordinate at all. */
  eventsWithoutPosition: number;
  gapCount: number;
  joinTolerance: number;
}

const SHOT_TYPES = new Set(["shot", "penalty"]);
const GOAL_TYPES = new Set(["goal", "own_goal"]);

function mirror(p: PathPoint, mirrored: boolean): PathPoint {
  // Match the Tagging Workspace projection exactly. The analyst's left/right
  // setting changes only the landscape length axis; the touchline side (y)
  // must never be inverted when the attacking direction changes.
  return mirrored ? { x: 100 - p.x, y: p.y } : p;
}

function pointOf(
  e: PathEvent,
  field: "start" | "end",
  mirrored: boolean,
): PathPoint | null {
  const x = field === "start" ? e.x_start : e.x_end;
  const y = field === "start" ? e.y_start : e.y_end;
  if (x == null || y == null) return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return mirror({ x, y }, mirrored);
}

export function pathDistance(a: PathPoint, b: PathPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function inFinalThird(p: PathPoint): boolean {
  return p.x >= FINAL_THIRD_X;
}

export function inBox(p: PathPoint): boolean {
  return p.x >= BOX.xMin && p.y >= BOX.yMin && p.y <= BOX.yMax;
}

/**
 * Build the single continuous path for one sequence.
 * Positions are taken verbatim (only mirrored); nothing is interpolated.
 */
export function buildSequencePath(params: {
  events: readonly PathEvent[];
  mirrored: boolean;
  joinTolerance?: number;
  arrowEvery?: number;
}): SequencePathModel {
  const tolerance = params.joinTolerance ?? PATH_JOIN_TOLERANCE;
  const arrowEvery = params.arrowEvery ?? ARROW_EVERY;

  const nodes: SequencePathNode[] = [];
  const segments: SequencePathSegment[] = [];
  let withPosition = 0;
  let withoutPosition = 0;
  let order = 0;

  for (const e of params.events) {
    const from = pointOf(e, "start", params.mirrored);
    const to = pointOf(e, "end", params.mirrored);
    if (!from && !to) {
      withoutPosition += 1;
      continue;
    }
    withPosition += 1;
    order += 1;

    const own: SequencePathNode[] = [];
    const primary = from ?? to!;
    own.push({
      key: `${e.id}-${from ? "start" : "end"}`,
      eventId: e.id,
      order,
      p: primary,
      role: from ? "start" : "end",
      emphasis: [],
    });
    if (from && to && pathDistance(from, to) > 0.4) {
      own.push({
        key: `${e.id}-end`,
        eventId: e.id,
        order,
        p: to,
        role: "end",
        emphasis: [],
      });
    }

    // Link from the previous node to this action's first position.
    const prev = nodes[nodes.length - 1];
    if (prev) {
      const d = pathDistance(prev.p, own[0]!.p);
      if (d > 0.4) {
        segments.push({
          key: `link-${prev.key}-${own[0]!.key}`,
          eventId: e.id,
          from: prev.p,
          to: own[0]!.p,
          kind: d <= tolerance ? "join" : "gap",
          distance: d,
          arrow: false,
        });
      }
    }
    if (own.length === 2) {
      segments.push({
        key: `act-${e.id}`,
        eventId: e.id,
        from: own[0]!.p,
        to: own[1]!.p,
        kind: "action",
        distance: pathDistance(own[0]!.p, own[1]!.p),
        arrow: false,
      });
    }
    nodes.push(...own);
  }

  // Sparse direction arrows: only every Nth drawn (non-gap) segment, plus the
  // last drawn segment so the finishing direction always reads.
  const drawable = segments.filter((s) => s.kind !== "gap");
  drawable.forEach((s, i) => {
    if ((i + 1) % arrowEvery === 0) s.arrow = true;
  });
  const lastDrawn = drawable[drawable.length - 1];
  if (lastDrawn) lastDrawn.arrow = true;

  // Emphasis: start, first final-third arrival, first box arrival, shots,
  // goals, terminal node. Derived from the same geometry source as the maps.
  if (nodes.length > 0) {
    nodes[0]!.emphasis.push("sequence_start");
    let sawFinalThird = false;
    let sawBox = false;
    for (const n of nodes) {
      if (!sawFinalThird && inFinalThird(n.p)) {
        n.emphasis.push("final_third_entry");
        sawFinalThird = true;
      }
      if (!sawBox && inBox(n.p)) {
        n.emphasis.push("box_entry");
        sawBox = true;
      }
    }
    const byId = new Map(params.events.map((e) => [e.id, e]));
    for (const n of nodes) {
      const t = byId.get(n.eventId)?.event_type ?? "";
      if (GOAL_TYPES.has(t)) n.emphasis.push("goal");
      else if (SHOT_TYPES.has(t)) n.emphasis.push("shot");
    }
    nodes[nodes.length - 1]!.emphasis.push("terminal");
  }

  return {
    nodes,
    segments,
    start: nodes[0]?.p ?? null,
    terminal: nodes.length > 1 ? nodes[nodes.length - 1]! : (nodes[0] ?? null),
    eventsWithPosition: withPosition,
    eventsWithoutPosition: withoutPosition,
    gapCount: segments.filter((s) => s.kind === "gap").length,
    joinTolerance: tolerance,
  };
}

// -- Order confidence -------------------------------------------------------
//
// Presentation alias over the engine's authoritative report (Phase 7.6). The
// engine decides; this file only keeps the map's local naming stable.

import {
  ORDER_CONFIDENCE_HELP as ENGINE_ORDER_HELP,
  ORDER_CONFIDENCE_LABEL as ENGINE_ORDER_LABEL,
  resolveSequenceOrder,
  type SequenceInputEvent,
  type SequenceOrderConfidence,
} from "@/lib/sequences";

export type OrderConfidence = "video" | "clock" | "coarse_clock" | "tag_order";

const FROM_ENGINE: Record<SequenceOrderConfidence, OrderConfidence> = {
  video: "video",
  clock: "clock",
  clock_coarse: "coarse_clock",
  tag_order: "tag_order",
};
const TO_ENGINE: Record<OrderConfidence, SequenceOrderConfidence> = {
  video: "video",
  clock: "clock",
  coarse_clock: "clock_coarse",
  tag_order: "tag_order",
};

export const ORDER_CONFIDENCE_LABEL: Record<OrderConfidence, string> = {
  video: ENGINE_ORDER_LABEL.video,
  clock: ENGINE_ORDER_LABEL.clock,
  coarse_clock: ENGINE_ORDER_LABEL.clock_coarse,
  tag_order: ENGINE_ORDER_LABEL.tag_order,
};

export const ORDER_CONFIDENCE_HELP: Record<OrderConfidence, string> = {
  video: ENGINE_ORDER_HELP.video,
  clock: ENGINE_ORDER_HELP.clock,
  coarse_clock: ENGINE_ORDER_HELP.clock_coarse,
  tag_order: ENGINE_ORDER_HELP.tag_order,
};

export function resolveOrderConfidence(events: readonly PathEvent[]): OrderConfidence {
  const report = resolveSequenceOrder(events as unknown as SequenceInputEvent[]);
  return FROM_ENGINE[report.confidence];
}

export function toEngineOrderConfidence(c: OrderConfidence): SequenceOrderConfidence {
  return TO_ENGINE[c];
}
