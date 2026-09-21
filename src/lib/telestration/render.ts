// The one renderer for telestration drawings. Used by the live editor, the
// meeting presenter and the snapshot export, so a drawing always looks the same
// wherever it is shown.
//
// Rendering happens in layers:
//   ground   — pitch shapes, projected through the pitch calibration and cut by
//              the player mask so people stay in front of them
//   overlay  — shapes that float above the picture (free hand, markers)
//   screen   — labels and counters, never projected
//
// The player mask itself is produced elsewhere (segmentation + manual masks);
// here it is only applied.

import { groundCirclePath, groundCrossLine, groundQuad, type Homography } from "./homography";
import {
  animationAt,
  layerOf,
  type Point,
  type RenderLayer,
  type Shape,
  type ToolKind,
} from "./shapes";

/** Kinds that lie on the grass unless the analyst says otherwise. */
export const GROUND_KINDS: readonly ToolKind[] = [
  "spotlight",
  "rect",
  "polygon",
  "line_group",
  "offside_line",
  "arrow",
  "curved_arrow",
  "dashed_arrow",
  "measure",
  "marker",
];

export type RenderPass = "ground" | "overlay" | "screen" | "all";

export interface RenderOptions {
  /** Pitch-plane calibration for the current camera, when the analyst set one. */
  perspective?: Homography | null;
  /** Which layer to draw. */
  layer?: RenderPass;
  /** Clip time in ms, used by animated shapes. */
  timeMs?: number;
}

export function isGroundShape(shape: Shape): boolean {
  return layerOf(shape) === "behind_players";
}

function passOf(layer: RenderLayer): RenderPass {
  return layer === "behind_players" ? "ground" : layer === "above_players" ? "overlay" : "screen";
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
  ctx.setLineDash(shape.dashed ? [lw * 3, lw * 3] : []);
  const baseAlpha = shape.opacity ?? 1;
  ctx.globalAlpha = baseAlpha;

  const pts = shape.points.map((p) => px(p, w, h));

  switch (shape.kind) {
    case "spotlight": {
      const ring = perspective ? groundCirclePath(perspective, shape.points[0]!, 0.055) : null;
      if (ring) {
        // Perspective ring: a real circle on the grass under the player.
        ctx.globalAlpha = baseAlpha * 0.85;
        ctx.lineWidth = lw * 1.4;
        tracePath(ctx, ring, w, h, true);
        ctx.stroke();
        ctx.globalAlpha = baseAlpha * 0.18;
        tracePath(ctx, ring, w, h, true);
        ctx.fill();
        break;
      }
      const [cx, cy] = pts[0]!;
      const r = Math.max(10, h * 0.055);
      ctx.globalAlpha = baseAlpha * 0.85;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.lineWidth = lw * 1.4;
      ctx.stroke();
      ctx.globalAlpha = baseAlpha * 0.18;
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
        ctx.globalAlpha = baseAlpha * (shape.fill ?? 0.2);
        tracePath(ctx, quad, w, h, true);
        ctx.fill();
        ctx.globalAlpha = baseAlpha;
        tracePath(ctx, quad, w, h, true);
        ctx.stroke();
        break;
      }
      const [a, b] = [pts[0]!, pts[pts.length - 1]!];
      const x = Math.min(a[0], b[0]);
      const y = Math.min(a[1], b[1]);
      const rw = Math.abs(b[0] - a[0]);
      const rh = Math.abs(b[1] - a[1]);
      ctx.globalAlpha = baseAlpha * (shape.fill ?? 0.2);
      ctx.fillRect(x, y, rw, rh);
      ctx.globalAlpha = baseAlpha;
      ctx.strokeRect(x, y, rw, rh);
      break;
    }
    case "polygon":
    case "player_mask": {
      // A manual mask is never drawn as a visible shape: it only feeds the
      // player mask, so nothing is painted here for it.
      if (shape.kind === "player_mask") break;
      ctx.beginPath();
      ctx.moveTo(pts[0]![0], pts[0]![1]);
      for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.closePath();
      ctx.globalAlpha = baseAlpha * (shape.fill ?? 0.2);
      ctx.fill();
      ctx.globalAlpha = baseAlpha;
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
    case "measure": {
      const a = pts[0]!;
      const b = pts[pts.length - 1]!;
      ctx.setLineDash([lw * 2, lw * 2]);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const p of [a, b]) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], lw * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (shape.label) {
        const size = Math.max(11, h * 0.03);
        ctx.font = `600 ${size}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textBaseline = "middle";
        ctx.fillText(shape.label, (a[0] + b[0]) / 2 + size * 0.3, (a[1] + b[1]) / 2 - size * 0.4);
      }
      break;
    }
    case "marker": {
      // A ring on the grass at the player's feet: the body always stays visible
      // above it, which is how broadcast telestration marks players.
      const ring = perspective ? groundCirclePath(perspective, shape.points[0]!, 0.035) : null;
      const [x, y] = pts[0]!;
      const fill = shape.fill ?? 0.2;
      if (ring) {
        ctx.globalAlpha = baseAlpha * fill;
        tracePath(ctx, ring, w, h, true);
        ctx.fill();
        ctx.globalAlpha = baseAlpha;
        ctx.lineWidth = lw * 1.2;
        tracePath(ctx, ring, w, h, true);
        ctx.stroke();
      } else {
        const r = Math.max(9, h * 0.032);
        ctx.globalAlpha = baseAlpha * fill;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = baseAlpha;
        ctx.lineWidth = lw * 1.2;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const label = shape.label ?? "";
      if (label) {
        const size = Math.max(11, h * 0.03);
        ctx.font = `800 ${size}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.globalAlpha = baseAlpha * 0.55;
        ctx.fillStyle = "#000000";
        const tw = ctx.measureText(label).width + size * 0.6;
        ctx.fillRect(x - tw / 2, y - size * 2.1, tw, size * 1.3);
        ctx.globalAlpha = baseAlpha;
        ctx.fillStyle = shape.color;
        ctx.fillText(label, x, y - size * 1.45);
      }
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
      ctx.globalAlpha = baseAlpha * 0.55;
      ctx.fillStyle = "#000000";
      ctx.fillRect(x - padX, y - size / 2 - padY, metrics.width + padX * 2, size + padY * 2);
      ctx.globalAlpha = baseAlpha;
      ctx.fillStyle = shape.color;
      ctx.fillText(text, x, y);
      break;
    }
  }
  ctx.restore();
}

function selectLayer(shapes: Shape[], layer: RenderOptions["layer"]): Shape[] {
  const visible = shapes.filter((s) => !s.hidden && s.kind !== "player_mask");
  if (!layer || layer === "all") return visible;
  return visible.filter((s) => passOf(layerOf(s)) === layer);
}

/** Applies a shape's animation offset for the given clip time. */
function atTime(shape: Shape, timeMs: number | undefined): Shape {
  if (!shape.keyframes || shape.keyframes.length === 0 || timeMs === undefined) return shape;
  const { dx, dy, opacity, scale, rotation } = animationAt(shape, timeMs);
  if (dx === 0 && dy === 0 && opacity === 1 && scale === 1 && rotation === 0) return shape;
  const cx = shape.points.reduce((sum, p) => sum + p.x, 0) / shape.points.length;
  const cy = shape.points.reduce((sum, p) => sum + p.y, 0) / shape.points.length;
  const radians = (rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    ...shape,
    points: shape.points.map((p) => {
      const x = (p.x - cx) * scale;
      const y = (p.y - cy) * scale;
      return { x: cx + x * cos - y * sin + dx, y: cy + x * sin + y * cos + dy };
    }),
    opacity: (shape.opacity ?? 1) * opacity,
  };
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

/**
 * Connects markers that belong to the same tactical chain, so a defensive line
 * of four or a midfield three is drawn as one shape on the grass.
 */
export function drawChains(
  ctx: CanvasRenderingContext2D,
  markers: Shape[],
  width: number,
  height: number,
) {
  const chains = new Map<string, Shape[]>();
  for (const marker of markers) {
    if (marker.kind !== "marker" || !marker.chainId || !marker.points[0]) continue;
    const list = chains.get(marker.chainId) ?? [];
    list.push(marker);
    chains.set(marker.chainId, list);
  }
  for (const list of chains.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => (a.chainIndex ?? 0) - (b.chainIndex ?? 0));
    const first = sorted[0]!;
    ctx.save();
    ctx.strokeStyle = first.color;
    ctx.globalAlpha = (first.opacity ?? 1) * 0.85;
    ctx.lineWidth = Math.max(1, (first.width * height) / 720);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    sorted.forEach((marker, i) => {
      const p = marker.points[0]!;
      const x = p.x * width;
      const y = p.y * height;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  }
}

/** Draws shapes without clearing, for compositing passes. */
export function drawInto(
  ctx: CanvasRenderingContext2D,
  shapes: Shape[],
  width: number,
  height: number,
  options: RenderOptions = {},
) {
  const selected = selectLayer(shapes, options.layer).map((shape) =>
    atTime(shape, options.timeMs),
  );
  drawChains(ctx, selected, width, height);
  for (const shape of selected) {
    if (shape.points.length === 0) continue;
    drawOne(ctx, shape, width, height, options.perspective ?? null);
  }
}

/** Paints manual mask polygons into a mask canvas as extra foreground. */
export function drawManualMasks(
  ctx: CanvasRenderingContext2D,
  shapes: Shape[],
  width: number,
  height: number,
  timeMs?: number,
) {
  const masks = shapes.filter(
    (s) =>
      s.kind === "player_mask" &&
      !s.hidden &&
      s.points.length >= 3 &&
      (timeMs === undefined || s.startTimeMs === undefined || timeMs >= s.startTimeMs) &&
      (timeMs === undefined || s.endTimeMs === undefined || timeMs <= s.endTimeMs),
  );
  if (masks.length === 0) return;
  ctx.save();
  for (const mask of masks) {
    ctx.save();
    ctx.globalCompositeOperation = mask.maskOperation === "subtract" ? "destination-out" : "source-over";
    ctx.fillStyle = "#ffffff";
    const feather = mask.feather ?? 2;
    ctx.filter = feather > 0 ? `blur(${feather}px)` : "none";
    ctx.beginPath();
    mask.points.forEach((p, i) => {
      const x = p.x * width;
      const y = p.y * height;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    const expand = mask.expand ?? 0;
    if (expand !== 0) {
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.abs(expand) * 2;
      ctx.strokeStyle = "#ffffff";
      ctx.globalCompositeOperation = expand > 0 ? "source-over" : "destination-out";
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Removes the player silhouette from a ground-layer canvas, so people in the
 * frame appear in front of the drawing.
 */
export function cutOutPlayers(
  ctx: CanvasRenderingContext2D,
  mask: CanvasImageSource,
  width: number,
  height: number,
) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.drawImage(mask, 0, 0, width, height);
  ctx.restore();
}

/**
 * Composes ground shapes (cut by the player mask), floating shapes and labels
 * onto a destination context in the right order.
 */
export function compositeLayers(
  ctx: CanvasRenderingContext2D,
  shapes: Shape[],
  width: number,
  height: number,
  options: RenderOptions & { mask?: CanvasImageSource | null; scratch?: HTMLCanvasElement } = {},
) {
  const mask = options.mask ?? null;
  const base = { perspective: options.perspective ?? null, timeMs: options.timeMs };
  if (mask) {
    const ground =
      options.scratch ?? (typeof document !== "undefined" ? document.createElement("canvas") : null);
    if (ground) {
      ground.width = width;
      ground.height = height;
      const gctx = ground.getContext("2d");
      if (gctx) {
        gctx.clearRect(0, 0, width, height);
        drawInto(gctx, shapes, width, height, { ...base, layer: "ground" });
        cutOutPlayers(gctx, mask, width, height);
        ctx.drawImage(ground, 0, 0, width, height);
      }
    }
  } else {
    drawInto(ctx, shapes, width, height, { ...base, layer: "ground" });
  }
  drawInto(ctx, shapes, width, height, { ...base, layer: "overlay" });
  drawInto(ctx, shapes, width, height, { ...base, layer: "screen" });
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
  options: RenderOptions & { mask?: CanvasImageSource | null; type?: "png" | "jpeg" } = {},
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
    let mask = options.mask ?? null;
    // Manual masks are authored in frame coordinates, so they are added to the
    // exported mask at export resolution.
    const manual = shapes.some((s) => s.kind === "player_mask");
    if (mask || manual) {
      const combined = document.createElement("canvas");
      combined.width = width;
      combined.height = height;
      const mctx = combined.getContext("2d");
      if (mctx) {
        if (mask) mctx.drawImage(mask, 0, 0, width, height);
        drawManualMasks(mctx, shapes, width, height, options.timeMs);
        mask = combined;
      }
    }
    compositeLayers(ctx, shapes, width, height, { ...options, mask });
    return options.type === "jpeg"
      ? canvas.toDataURL("image/jpeg", 0.92)
      : canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}
