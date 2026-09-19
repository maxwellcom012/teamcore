// The one renderer for telestration drawings. Used by the live editor, the
// meeting presenter and the snapshot export, so a drawing always looks the same
// wherever it is shown.

import type { Point, Shape } from "./shapes";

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

function drawOne(ctx: CanvasRenderingContext2D, shape: Shape, w: number, h: number) {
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
      const a = pts[0]!;
      const b = pts[pts.length - 1]!;
      // Extend the tagged segment across the whole frame, keeping its slope.
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = (dx / len) * w * 2;
      const uy = (dy / len) * w * 2;
      ctx.setLineDash([lw * 5, lw * 3]);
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

/** Clears the canvas and draws every shape in order. */
export function renderShapes(
  ctx: CanvasRenderingContext2D,
  shapes: Shape[],
  width: number,
  height: number,
) {
  ctx.clearRect(0, 0, width, height);
  for (const shape of shapes) {
    if (shape.points.length === 0) continue;
    drawOne(ctx, shape, width, height);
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
    renderOnTop(ctx, shapes, width, height);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

function renderOnTop(
  ctx: CanvasRenderingContext2D,
  shapes: Shape[],
  width: number,
  height: number,
) {
  for (const shape of shapes) {
    if (shape.points.length === 0) continue;
    drawOne(ctx, shape, width, height);
  }
}
