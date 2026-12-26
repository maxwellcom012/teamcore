import type {
  Annotation,
  AnnotationKind,
  AnnotationLayer,
  AnnotationStyle,
  Point,
} from "../core/contracts/telestration-engine";
import { defaultControls } from "./geometry";
import { newId } from "./document";
import { canMove, DEFAULT_DIM, DEFAULT_ENTRANCE, DEFAULT_GLOW, MARKER_FEET } from "./materials";

export type ToolId =
  | "select"
  | "arrow"
  | "curved_arrow"
  | "dashed_arrow"
  | "pen"
  | "rectangle"
  | "ellipse"
  | "polygon"
  | "line"
  | "spotlight"
  | "text"
  | "measurement"
  | "formation"
  | "label"
  | "lofted_arrow"
  | "ribbon_arrow"
  | "chevron_arrow"
  | "ring"
  | "player_tag"
  | "pitch_text"
  | "neon_ring"
  | "disc_ring"
  | "arrow_3d"
  | "zone_3d"
  | "player_marker";

export interface ToolDef {
  readonly id: ToolId;
  readonly label: string;
  readonly key: string;
  /** How the tool is drawn: drag a segment, drag a box, freehand, click points, click to place. */
  readonly mode: "none" | "segment" | "box" | "freehand" | "polygon" | "place";
}

export const TOOLS: readonly ToolDef[] = [
  { id: "select", label: "Select", key: "v", mode: "none" },
  { id: "arrow", label: "Arrow", key: "a", mode: "segment" },
  { id: "curved_arrow", label: "Curved arrow", key: "c", mode: "segment" },
  { id: "dashed_arrow", label: "Dashed arrow", key: "d", mode: "segment" },
  { id: "lofted_arrow", label: "Long ball (arc + shadow)", key: "b", mode: "segment" },
  { id: "ribbon_arrow", label: "Broadcast arrow", key: "w", mode: "segment" },
  { id: "chevron_arrow", label: "Run arrow", key: "h", mode: "segment" },
  { id: "arrow_3d", label: "3D ground arrow", key: "y", mode: "segment" },
  { id: "line", label: "Line", key: "l", mode: "segment" },
  { id: "pen", label: "Pen", key: "p", mode: "freehand" },
  { id: "rectangle", label: "Rectangle", key: "r", mode: "box" },
  { id: "ellipse", label: "Ellipse", key: "e", mode: "box" },
  { id: "polygon", label: "Zone", key: "g", mode: "polygon" },
  { id: "zone_3d", label: "3D zone (walls)", key: "z", mode: "polygon" },
  { id: "formation", label: "Formation line", key: "n", mode: "polygon" },
  { id: "ring", label: "Player ring", key: "i", mode: "box" },
  { id: "neon_ring", label: "Neon ring", key: "u", mode: "box" },
  { id: "disc_ring", label: "3D base ring", key: "q", mode: "box" },
  { id: "spotlight", label: "3D Spotlight", key: "o", mode: "box" },
  { id: "measurement", label: "Distance link", key: "m", mode: "segment" },
  { id: "player_marker", label: "Player spotlight (ID + ring)", key: ".", mode: "place" },
  { id: "player_tag", label: "Player tag", key: "j", mode: "place" },
  { id: "pitch_text", label: "Pitch text (3D)", key: "x", mode: "place" },
  { id: "text", label: "Text", key: "t", mode: "place" },
  { id: "label", label: "Label", key: "k", mode: "place" },
];

export const PALETTE = ["#ffd400", "#ffffff", "#34d399", "#38bdf8", "#f87171", "#fb923c", "#c084fc", "#0a0f14"];

export const DEFAULT_STYLE: AnnotationStyle = {
  stroke: "#ffd400",
  strokeWidth: 5,
  opacity: 1,
  fillOpacity: 0.2,
  dash: "solid",
  arrowHeads: "end",
};

const KIND_NAME: Record<AnnotationKind, string> = {
  arrow: "Arrow",
  curved_arrow: "Curved arrow",
  pen: "Pen",
  rectangle: "Rectangle",
  ellipse: "Ellipse",
  polygon: "Zone",
  line: "Line",
  spotlight: "3D Spotlight",
  text: "Text",
  measurement: "Distance",
  lofted_arrow: "Long ball",
  ribbon_arrow: "Broadcast arrow",
  chevron_arrow: "Run arrow",
  ring: "Player ring",
  player_tag: "Player tag",
  pitch_text: "Pitch text",
  neon_ring: "Neon ring",
  disc_ring: "3D ring",
  arrow_3d: "3D arrow",
  zone_3d: "3D zone",
  formation: "Formation line",
  player_marker: "Player spotlight",
  label: "Label",
};

/** Ground-level by default (future: drawn behind players); text sits above. */
function defaultLayer(kind: AnnotationKind): AnnotationLayer {
  return kind === "text" || kind === "label" || kind === "player_tag" || kind === "lofted_arrow" ? "above" : "ground";
}

export interface CreateContext {
  readonly style: AnnotationStyle;
  readonly frame: number;
  readonly count: number;
  /** Pitch reading in force where the object is drawn. */
  readonly calibrationId?: string | undefined;
}

function base(kind: AnnotationKind, ctx: CreateContext) {
  return {
    id: newId(),
    name: `${KIND_NAME[kind]} ${ctx.count + 1}`,
    layer: defaultLayer(kind),
    locked: false,
    hidden: false,
    startFrame: ctx.frame,
    endFrame: null,
    ...(ctx.calibrationId && defaultLayer(kind) !== "screen" ? { calibrationId: ctx.calibrationId } : {}),
  };
}

/** Builds the annotation for a tool from normalised points gathered while drawing. */
/** Fewest clicked points a click-by-click tool needs before it can be finished. */
export function minimumPoints(tool: ToolId): number {
  return tool === "formation" ? 2 : 3;
}

/** Kinds whose look has an adjustable 3D strength, and what that strength is called. */
export function depthLabel(kind: AnnotationKind): string | null {
  if (kind === "pitch_text") return "3D thickness";
  if (kind === "disc_ring" || kind === "arrow_3d") return "3D thickness";
  if (kind === "zone_3d") return "Wall height";
  return null;
}

/** New graphics that can move start moving; the analyst can switch it off per graphic. */
export function createAnnotation(tool: ToolId, points: readonly Point[], ctx: CreateContext): Annotation | null {
  const made = build(tool, points, ctx);
  if (!made || made.kind === "pen" || made.kind === "measurement") return made;
  const style = { ...made.style, motionSeconds: made.style.motionSeconds ?? DEFAULT_ENTRANCE, ...(canMove(made.kind) && made.style.live == null ? { live: true } : {}) };
  return { ...made, style } as Annotation;
}

function build(tool: ToolId, points: readonly Point[], ctx: CreateContext): Annotation | null {
  const a = points[0];
  const b = points[points.length - 1];
  if (!a || !b) return null;
  const style = ctx.style;
  switch (tool) {
    case "arrow":
      return { ...base("arrow", ctx), kind: "arrow", points: [a, b], style: { ...style, arrowHeads: "end" } };
    case "dashed_arrow":
      return { ...base("arrow", ctx), kind: "arrow", points: [a, b], style: { ...style, dash: "dashed", arrowHeads: "end" } };
    case "line":
      return { ...base("line", ctx), kind: "line", points: [a, b], style: { ...style, arrowHeads: "none" } };
    case "measurement":
      return { ...base("measurement", ctx), kind: "measurement", points: [a, b], text: "", style: { ...style, arrowHeads: "none", dash: "solid" } };
    case "lofted_arrow": {
      // The middle point is the top of the flight; it starts well above the straight line.
      const lift = Math.max(0.08, Math.hypot(b.x - a.x, b.y - a.y) * 0.45);
      const apex = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - lift };
      return { ...base("lofted_arrow", ctx), kind: "lofted_arrow", points: [a, apex, b], style: { ...style, arrowHeads: "end", dash: "solid" } };
    }
    case "ribbon_arrow":
    case "chevron_arrow":
      return { ...base(tool, ctx), kind: tool, points: [a, b], style: { ...style, arrowHeads: "end", dash: "solid" } };
    case "arrow_3d":
      return { ...base("arrow_3d", ctx), kind: "arrow_3d", points: [a, b], style: { ...style, arrowHeads: "end", dash: "solid", depth: style.depth ?? 0.5 } };
    case "zone_3d":
      return points.length < 3 ? null : { ...base("zone_3d", ctx), kind: "zone_3d", points: [...points], style: { ...style, arrowHeads: "none", depth: style.depth ?? 0.5 } };
    case "curved_arrow": {
      const [c1, c2] = defaultControls(a, b);
      return { ...base("curved_arrow", ctx), kind: "curved_arrow", points: [a, c1, c2, b], style: { ...style, arrowHeads: "end" } };
    }
    case "pen":
      return points.length < 2 ? null : { ...base("pen", ctx), kind: "pen", points: [...points], style: { ...style, arrowHeads: "none" } };
    case "polygon":
      return points.length < 3 ? null : { ...base("polygon", ctx), kind: "polygon", points: [...points], style: { ...style, arrowHeads: "none" } };
    case "formation":
      return points.length < 2 ? null : { ...base("formation", ctx), kind: "formation", points: [...points], style: { ...style, arrowHeads: "none", formationFill: style.formationFill ?? true, glow: style.glow ?? DEFAULT_GLOW, motionSeconds: style.motionSeconds ?? 0.8 }, playerLabels: points.map(() => ""), edgeLabels: points.slice(1).map(() => "") };
    case "rectangle":
    case "ellipse":
    case "ring":
    case "neon_ring":
    case "disc_ring":
    case "spotlight": {
      const box = {
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        width: Math.abs(b.x - a.x),
        height: Math.abs(b.y - a.y),
        rotation: 0,
      };
      const extra = tool === "ring" ? { glow: style.glow ?? DEFAULT_GLOW, segments: style.segments ?? 1, gap: style.gap ?? 0 } : tool === "disc_ring" ? { depth: style.depth ?? 0.5 }
        : tool === "neon_ring" ? { glow: style.glow ?? DEFAULT_GLOW, segments: style.segments ?? 8, gap: style.gap ?? 0.28 }
        : tool === "spotlight" ? { glow: style.glow ?? DEFAULT_GLOW, dim: style.dim ?? DEFAULT_DIM, motionSeconds: style.motionSeconds ?? 0.6 }
        : {};
      return { ...base(tool, ctx), kind: tool, box, style: { ...style, arrowHeads: "none", ...extra } };
    }
    case "text":
      return {
        ...base("text", ctx),
        kind: "text",
        box: { x: a.x, y: a.y, width: 0.2, height: 0.05, rotation: 0 },
        text: "Text",
        style: { ...style, arrowHeads: "none" },
      };
    case "player_tag":
      return {
        ...base("player_tag", ctx),
        kind: "player_tag",
        box: { x: a.x - 0.075, y: a.y - 0.07, width: 0.15, height: 0.042, rotation: 0 },
        text: "10 PLAYER",
        style: { ...style, arrowHeads: "none" },
      };
    case "player_marker": {
      // The click is where the player stands; the name card rises above the head.
      const width = 0.1, height = 0.2;
      return {
        ...base("player_marker", ctx),
        kind: "player_marker",
        box: { x: a.x - width / 2, y: a.y - height * MARKER_FEET, width, height, rotation: 0 },
        text: "10 PLAYER",
        style: { ...style, arrowHeads: "none", glow: style.glow ?? DEFAULT_GLOW, segments: style.segments ?? 8, gap: style.gap ?? 0.28, motionSeconds: style.motionSeconds ?? 0.7 },
      };
    }
    case "pitch_text":
      return {
        ...base("pitch_text", ctx),
        kind: "pitch_text",
        box: { x: a.x, y: a.y, width: 0.26, height: 0.09, rotation: -8 },
        text: "ZONE",
        style: { ...style, arrowHeads: "none", depth: 0 },
      };
    case "label":
      return {
        ...base("label", ctx),
        kind: "label",
        box: { x: a.x, y: a.y, width: 0.16, height: 0.045, rotation: 0 },
        text: "Pressing trigger",
        style: { ...style, arrowHeads: "none", fillOpacity: 0.9 },
      };
    default:
      return null;
  }
}

/** Ignore accidental clicks with a drawing tool. */
export function largeEnough(tool: ToolId, points: readonly Point[], minSize = 0.006): boolean {
  const a = points[0];
  const b = points[points.length - 1];
  if (!a || !b) return false;
  if (tool === "text" || tool === "label" || tool === "player_tag" || tool === "player_marker" || tool === "pitch_text") return true;
  if (tool === "polygon" || tool === "zone_3d") return points.length >= 3;
  if (tool === "formation") return points.length >= 2;
  return Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) >= minSize;
}
