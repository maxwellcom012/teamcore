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
  | "counter";

export interface Point {
  x: number;
  y: number;
}

export interface Shape {
  id: string;
  kind: ToolKind;
  points: Point[];
  color: string;
  width: number;
  /** Text label for text / counter shapes. */
  label?: string;
  /** Fill opacity for zones (0–1). */
  fill?: number;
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
  ]),
  points: z.array(pointSchema).min(1).max(400),
  color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
  width: z.number().min(1).max(20),
  label: z.string().max(80).optional(),
  fill: z.number().min(0).max(1).optional(),
});

export const shapesSchema = z.array(shapeSchema).max(120);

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
};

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
