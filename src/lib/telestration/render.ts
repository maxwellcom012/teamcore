// The one renderer for telestration drawings. Used by the live editor, the
// meeting presenter and the snapshot export, so a drawing always looks the same
// wherever it is shown.
//
// Shapes that lie on the grass (spotlight, zones, tactical lines, offside line)
// can be drawn through a pitch-plane calibration so they follow the camera
// perspective, and can be clipped to the grass so players stay in front of them.

import {
  groundCirclePath,
  groundCrossLine,
  groundQuad,
  type Homography,
} from "./homography";
import { buildGrassMask, clipToGrass } from "./occlusion";
import type { Point, Shape, ToolKind } from "./shapes";

/** Shapes that belong on the grass; everything else floats above the picture. */
export const GROUND_KINDS: readonly ToolKind[] = [
  "spotlight",
  "rect",
  "polygon",
  "line_group",
  "offside_line",
];

export interface RenderOptions {
  /** Pitch-plane calibration for the current camera, when the analyst set one. */
  perspective?: Homography | null;
  /** Draw only ground shapes, only floating shapes, or both. */
  layer?: "ground" | "overlay" | "all";
}

export function isGroundShape(shape: Shape): boolean {
  return GROUND_KINDS.includes(shape.kind);
}

function px(p: Point, w: number, h: number): [number, number] {
  return [p.x * w, p.y * h];
}

function strokeWidth(shape: Shape, h: number): number {
  // Widths are authored against a 720px-tall frame and scale with the canvas.
  return Math.max(1, (shape.width * h) / 720);
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  from: [number, number],
  to: [number, number],
  size: number,
) {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const spread = Math.PI / 7;
  ctx.beginPath();
  ctx.moveTo(to[0], to[1]);
  ctx.lineTo(to[0] - size * Math.cos(angle - spread), to[1] - size * Math.sin(angle - spread));
  ctx.lineTo(to[0] - size * Math.cos(angle + spread), to[1] - size * Math.sin(angle + spread));
  ctx.closePath();
  ctx.fill();
}

function tracePath(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  w: number,
  h: number,
  close: boolean,
) {
  ctx.beginPath();
  points.forEach((p, i) => {
    const [x, y] = px(p, w, h);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  if (close) ctx.closePath();
}

function drawOne(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  w: number,
  h: number,
  perspective?: Homography | null,
) {
  const lw = strokeWidth(shape, h);
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.color;
  ctx.lineWidth = lw;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.setLineDash([]);

  const pts = shape.points.map((p) => px(p, w, h));

  switch (shape.kind) {
    case "spotlight": {
      const ring = perspective
        ? groundCirclePath(perspective, shape.points[0]!, 0.055)
        : null;
      if (ring) {
        // Perspective ring: a real circle on the grass under the player.
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = lw * 1.4;
        tracePath(ctx, ring, w, h, true);
        ctx.stroke();
        ctx.globalAlpha = 0.18;
        tracePath(ctx, ring, w, h, true);
        ctx.fill();
        break;
      }
      const [cx, cy] = pts[0]!;
      const r = Math.max(10, h * 0.055);
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.lineWidth = lw * 1.4;
      ctx.stroke();
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "arrow":
    case "dashed_arrow": {
      const [a, b] = [pts[0]!, pts[pts.length - 1]!];
      if (shape.kind === "dashed_arrow") ctx.setLineDash([lw * 3, lw * 3]);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      ctx.setLineDash([]);
      drawArrowHead(ctx, a, b, lw * 4.5);
      break;
    }
    case "curved_arrow": {
      const a = pts[0]!;
      const c = pts[1] ?? pts[0]!;
      const b = pts[2] ?? c;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]);
      ctx.stroke();
      drawArrowHead(ctx, c, b, lw * 4.5);
      break;
    }
    case "rect": {
      const quad =
        perspective && shape.points.length >= 2
          ? groundQuad(perspective, shape.points[0]!, shape.points[shape.points.length - 1]!)
          : null;
      if (quad) {
        ctx.globalAlpha = shape.fill ?? 0.2;
        tracePath(ctx, quad, w, h, true);
        ctx.fill();
        ctx.globalAlpha = 1;
        tracePath(ctx, quad, w, h, true);
        ctx.stroke();
        break;
      }
      const [a, b] = [pts[0]!, pts[pts.length - 1]!];
      const x = Math.min(a[0], b[0]);
      const y = Math.min(a[1], b[1]);
      const rw = Math.abs(b[0] - a[0]);
      const rh = Math.abs(b[1] - a[1]);
      ctx.globalAlpha = shape.fill ?? 0.2;
      ctx.fillRect(x, y, rw, rh);
      ctx.globalAlpha = 1;
      ctx.strokeRect(x, y, rw, rh);
      break;
    }
    case "polygon": {
      ctx.beginPath();
      ctx.moveTo(pts[0]![0], pts[0]![1]);
      for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.closePath();
      ctx.globalAlpha = shape.fill ?? 0.2;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
      break;
    }
    case "line_group": {
      ctx.beginPath();
      ctx.moveTo(pts[0]![0], pts[0]![1]);
      for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], lw * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "offside_line": {
      const line = perspective ? groundCrossLine(perspective, shape.points[0]!) : null;
      ctx.setLineDash([lw * 5, lw * 3]);
      if (line) {
        // Perspective offside line: a true across-the-pitch line on the grass.
        tracePath(ctx, line, w, h, false);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }
      const a = pts[0]!;
      const b = pts[pts.length - 1]!;
      // Extend the tagged segment across the whole frame, keeping its slope.
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = (dx / len) * w * 2;
      const uy = (dy / len) * w * 2;
      ctx.beginPath();
      ctx.moveTo(a[0] - ux, a[1] - uy);
      ctx.lineTo(a[0] + ux, a[1] + uy);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }
    case "pen": {
      ctx.beginPath();
      ctx.moveTo(pts[0]![0], pts[0]![1]);
      for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      break;
    }
    case "text":
    case "counter": {
      const [x, y] = pts[0]!;
      const size = Math.max(12, h * (shape.kind === "counter" ? 0.055 : 0.04));
      ctx.font = `700 ${size}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      const text = shape.label ?? "";
      const metrics = ctx.measureText(text);
      const padX = size * 0.4;
      const padY = size * 0.32;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = "#000000";
      ctx.fillRect(x - padX, y - size / 2 - padY, metrics.width + padX * 2, size + padY * 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = shape.color;
      ctx.fillText(text, x, y);
      break;
    }
  }
  ctx.restore();
}

function selectLayer(shapes: Shape[], layer: RenderOptions["layer"]): Shape[] {
  if (!layer || layer === "all") return shapes;
  return shapes.filter((s) => (layer === "ground" ? isGroundShape(s) : !isGroundShape(s)));
}

/** Clears the canvas and draws every shape in order. */
export function renderShapes(
  ctx: CanvasRenderingContext2D,
  shapes: Shape[],
  width: number,
  height: number,
  options: RenderOptions = {},
) {
  ctx.clearRect(0, 0, width, height);
  drawInto(ctx, shapes, width, height, options);
}

/** Draws shapes without clearing, for compositing passes. */
export function drawInto(
  ctx: CanvasRenderingContext2D,
  shapes: Shape[],
  width: number,
  height: number,
  options: RenderOptions = {},
) {
  for (const shape of selectLayer(shapes, options.layer)) {
    if (shape.points.length === 0) continue;
    drawOne(ctx, shape, width, height, options.perspective ?? null);
  }
}

/**
 * Composes the current video frame with its drawing into a PNG data URL.
 * Returns null when the frame cannot be read (for example a cross-origin video
 * the browser refuses to copy) so callers can explain it instead of failing.
 */
export function snapshotFrame(
  video: HTMLVideoElement,
  shapes: Shape[],
  maxWidth = 1920,
  options: RenderOptions & { occlusion?: boolean } = {},
): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const scale = Math.min(1, maxWidth / vw);
  const width = Math.round(vw * scale);
  const height = Math.round(vh * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  try {
    ctx.drawImage(video, 0, 0, width, height);
    const mask = options.occlusion ? buildGrassMask(video) : null;
    if (mask) {
      // Ground drawings are keyed to the grass so players stay in front of them.
      const ground = document.createElement("canvas");
      ground.width = width;
      ground.height = height;
      const gctx = ground.getContext("2d");
      if (gctx) {
        drawInto(gctx, shapes, width, height, { ...options, layer: "ground" });
        clipToGrass(gctx, mask, width, height);
        ctx.drawImage(ground, 0, 0);
      }
      drawInto(ctx, shapes, width, height, { ...options, layer: "overlay" });
    } else {
      drawInto(ctx, shapes, width, height, { ...options, layer: "all" });
    }
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}
