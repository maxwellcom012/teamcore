// Telestration shape model.
//
// Every shape stores its points in normalized video-frame coordinates (0–1 on
// both axes), so a drawing made on a phone renders identically on a projector.
// Shapes are drawings only: they never create events, statistics or timings.

import { z } from "zod";

export type ToolKind =
  | "spotlight"
  | "arrow"
  | "curved_arrow"
  | "dashed_arrow"
  | "rect"
  | "polygon"
  | "line_group"
  | "offside_line"
  | "pen"
  | "text"
  | "counter"
  | "marker"
  | "measure"
  | "player_mask";

/**
 * Where a shape sits in the picture.
 * - behind_players: on the pitch, people stay in front of it
 * - above_players: floats over everything in the frame
 * - screen_space: interface-style label, never projected to the pitch
 */
export type RenderLayer = "behind_players" | "above_players" | "screen_space";

export interface Point {
  x: number;
  y: number;
}

/** One animation step: where the shape is at a moment of the clip. */
export interface Keyframe {
  /** Milliseconds from the start of the drawing's moment. */
  t: number;
  /** Offset applied to every point of the shape at this time. */
  dx: number;
  dy: number;
  opacity?: number;
  scale?: number;
  rotation?: number;
}

export type MaskOperation = "add" | "subtract";
export type MaskSource = "instance" | "propagated" | "manual";

export interface Shape {
  id: string;
  kind: ToolKind;
  points: Point[];
  color: string;
  width: number;
  /** Text label for text / counter / marker shapes. */
  label?: string;
  /** Fill opacity for zones (0–1). */
  fill?: number;
  /** Overall opacity (0–1); defaults to fully opaque. */
  opacity?: number;
  /** Explicit layer; when absent the tool's default is used. */
  renderLayer?: RenderLayer;
  /** Dashed outline for shapes that are solid by default. */
  dashed?: boolean;
  /** Optional link to a squad player for markers. */
  playerId?: string;
  /** Simple movement/fade animation for tactical explanations. */
  keyframes?: Keyframe[];
  /** Locked shapes cannot be moved or selected. */
  locked?: boolean;
  /** Hidden shapes stay saved but are not drawn. */
  hidden?: boolean;
  /** Manual player-mask metadata. Kept in the annotation JSON, never the video. */
  trackingId?: string;
  maskOperation?: MaskOperation;
  maskSource?: MaskSource;
  maskConfidence?: number;
  feather?: number;
  expand?: number;
  startTimeMs?: number;
  endTimeMs?: number;
  /** Markers placed in the same tactical chain (defensive line, midfield line). */
  chainId?: string;
  /** Order of this marker inside its chain (1 → 2 → 3). */
  chainIndex?: number;
}

const pointSchema = z.object({ x: z.number().min(-0.5).max(1.5), y: z.number().min(-0.5).max(1.5) });

export const shapeSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum([
    "spotlight",
    "arrow",
    "curved_arrow",
    "dashed_arrow",
    "rect",
    "polygon",
    "line_group",
    "offside_line",
    "pen",
    "text",
    "counter",
    "marker",
    "measure",
    "player_mask",
  ]),
  points: z.array(pointSchema).min(1).max(400),
  color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
  width: z.number().min(1).max(20),
  label: z.string().max(80).optional(),
  fill: z.number().min(0).max(1).optional(),
  opacity: z.number().min(0).max(1).optional(),
  renderLayer: z.enum(["behind_players", "above_players", "screen_space"]).optional(),
  dashed: z.boolean().optional(),
  playerId: z.string().max(64).optional(),
  keyframes: z
    .array(
      z.object({
        t: z.number().min(0).max(600000),
        dx: z.number().min(-1.5).max(1.5),
        dy: z.number().min(-1.5).max(1.5),
        opacity: z.number().min(0).max(1).optional(),
        scale: z.number().min(0.1).max(8).optional(),
        rotation: z.number().min(-360).max(360).optional(),
      }),
    )
    .max(20)
    .optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
  trackingId: z.string().max(64).optional(),
  maskOperation: z.enum(["add", "subtract"]).optional(),
  maskSource: z.enum(["instance", "propagated", "manual"]).optional(),
  maskConfidence: z.number().min(0).max(1).optional(),
  feather: z.number().min(0).max(24).optional(),
  expand: z.number().min(-24).max(24).optional(),
  startTimeMs: z.number().min(0).max(86400000).optional(),
  endTimeMs: z.number().min(0).max(86400000).optional(),
  chainId: z.string().max(64).optional(),
  chainIndex: z.number().min(0).max(999).optional(),
});

export const shapesSchema = z.array(shapeSchema).max(160);

/** Drawing colours available in the palette (kept few and high-contrast). */
export const TELESTRATION_COLORS = [
  "#facc15",
  "#22c55e",
  "#ef4444",
  "#38bdf8",
  "#ffffff",
  "#111827",
] as const;

/** How many points each tool needs before the shape is complete. */
export const POINTS_NEEDED: Record<ToolKind, number | "many"> = {
  spotlight: 1,
  arrow: 2,
  curved_arrow: 3,
  dashed_arrow: 2,
  rect: 2,
  polygon: "many",
  line_group: "many",
  offside_line: 2,
  pen: "many",
  text: 1,
  counter: 1,
  marker: 1,
  measure: 2,
  player_mask: "many",
};

export const TOOL_LABEL: Record<ToolKind, string> = {
  spotlight: "Spotlight",
  arrow: "Pass arrow",
  curved_arrow: "Curved run",
  dashed_arrow: "Off-ball run",
  rect: "Zone",
  polygon: "Free zone",
  line_group: "Tactical line",
  offside_line: "Offside line",
  pen: "Free hand",
  text: "Text",
  counter: "Counter",
  marker: "Player marker",
  measure: "Distance",
  player_mask: "Manual player mask",
};

/** Single-key shortcut per tool, shown in the palette. */
export const TOOL_SHORTCUT: Record<ToolKind, string> = {
  spotlight: "s",
  arrow: "a",
  curved_arrow: "c",
  dashed_arrow: "d",
  rect: "z",
  polygon: "g",
  line_group: "l",
  offside_line: "o",
  pen: "p",
  text: "t",
  counter: "n",
  marker: "m",
  measure: "r",
  player_mask: "k",
};

/**
 * Default layer per tool. Pitch shapes sit behind people; labels float above,
 * which is the behaviour analysts expect from broadcast telestration.
 */
export const DEFAULT_LAYER: Record<ToolKind, RenderLayer> = {
  spotlight: "behind_players",
  arrow: "behind_players",
  curved_arrow: "behind_players",
  dashed_arrow: "behind_players",
  rect: "behind_players",
  polygon: "behind_players",
  line_group: "behind_players",
  offside_line: "behind_players",
  measure: "behind_players",
  pen: "above_players",
  // Player markers are rings on the grass at the player's feet, so people in
  // the frame stay fully visible above them.
  marker: "behind_players",
  text: "screen_space",
  counter: "screen_space",
  player_mask: "screen_space",
};

export function layerOf(shape: Shape): RenderLayer {
  return shape.renderLayer ?? DEFAULT_LAYER[shape.kind];
}

export function isComplete(kind: ToolKind, count: number): boolean {
  const need = POINTS_NEEDED[kind];
  return need === "many" ? count >= 2 : count >= need;
}

export function newShapeId(): string {
  // Called from user interaction only (never module scope).
  return `s${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Position offset of an animated shape at a moment of the clip. Between two
 * keyframes the movement is linear, which is enough to show a run or a pass.
 */
export function animationAt(shape: Shape, timeMs: number): { dx: number; dy: number; opacity: number; scale: number; rotation: number } {
  const frames = shape.keyframes;
  if (!frames || frames.length === 0) return { dx: 0, dy: 0, opacity: 1, scale: 1, rotation: 0 };
  const sorted = [...frames].sort((a, b) => a.t - b.t);
  const first = sorted[0]!;
  if (timeMs <= first.t) return { dx: first.dx, dy: first.dy, opacity: first.opacity ?? 1, scale: first.scale ?? 1, rotation: first.rotation ?? 0 };
  const last = sorted[sorted.length - 1]!;
  if (timeMs >= last.t) return { dx: last.dx, dy: last.dy, opacity: last.opacity ?? 1, scale: last.scale ?? 1, rotation: last.rotation ?? 0 };
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]!;
    const b = sorted[i]!;
    if (timeMs > b.t) continue;
    const span = Math.max(1, b.t - a.t);
    const k = (timeMs - a.t) / span;
    return {
      dx: a.dx + (b.dx - a.dx) * k,
      dy: a.dy + (b.dy - a.dy) * k,
      opacity: (a.opacity ?? 1) + ((b.opacity ?? 1) - (a.opacity ?? 1)) * k,
      scale: (a.scale ?? 1) + ((b.scale ?? 1) - (a.scale ?? 1)) * k,
      rotation: (a.rotation ?? 0) + ((b.rotation ?? 0) - (a.rotation ?? 0)) * k,
    };
  }
  return { dx: last.dx, dy: last.dy, opacity: last.opacity ?? 1, scale: last.scale ?? 1, rotation: last.rotation ?? 0 };
}
