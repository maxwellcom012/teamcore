import { ok, fail, StudioError, type Result } from "../../core/errors";
import type {
  CompositeRequest,
  PlayerInstanceMask,
  RenderLayer,
  TelestrationEngine,
  TelestrationShape,
} from "../../core/contracts";

const COMPOSITE_ORDER = [
  "video",
  "ground_annotations",
  "player_masks",
  "player_foreground",
  "above_player_annotations",
  "screen_space_text",
] as const;

function surface(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return canvas;
}

function visibleAt(shape: TelestrationShape, time: number): boolean {
  if (shape.startTime !== undefined && time < shape.startTime) return false;
  if (shape.endTime !== undefined && time > shape.endTime) return false;
  return true;
}

/** Linear keyframe interpolation for tactical animation (no video editing). */
export function interpolate(
  shape: TelestrationShape,
  time: number,
): { points: readonly { x: number; y: number }[]; opacity: number } {
  const frames = shape.keyframes ?? [];
  if (frames.length === 0) return { points: shape.points, opacity: shape.opacity };
  const sorted = [...frames].sort((a, b) => a.timeSeconds - b.timeSeconds);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  if (time <= first.timeSeconds) {
    return { points: first.points ?? shape.points, opacity: first.opacity ?? shape.opacity };
  }
  if (time >= last.timeSeconds) {
    return { points: last.points ?? shape.points, opacity: last.opacity ?? shape.opacity };
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    if (time < a.timeSeconds || time > b.timeSeconds) continue;
    const span = b.timeSeconds - a.timeSeconds || 1e-9;
    const t = (time - a.timeSeconds) / span;
    const pa = a.points ?? shape.points;
    const pb = b.points ?? shape.points;
    const points = pa.map((point, index) => {
      const target = pb[index] ?? point;
      return { x: point.x + (target.x - point.x) * t, y: point.y + (target.y - point.y) * t };
    });
    const oa = a.opacity ?? shape.opacity;
    const ob = b.opacity ?? shape.opacity;
    return { points, opacity: oa + (ob - oa) * t };
  }
  return { points: shape.points, opacity: shape.opacity };
}

function strokeShape(
  ctx: CanvasRenderingContext2D,
  shape: TelestrationShape,
  time: number,
  size: { width: number; height: number },
): void {
  const { points, opacity } = interpolate(shape, time);
  if (points.length === 0) return;
  const toPx = (p: { x: number; y: number }) => ({ x: p.x * size.width, y: p.y * size.height });
  const px = points.map(toPx);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.color;
  ctx.lineWidth = Math.max(1, shape.width);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.setLineDash(
    shape.dash === "dashed" ? [12, 8] : shape.dash === "dotted" ? [2, 7] : [],
  );

  const first = px[0]!;
  const last = px[px.length - 1]!;

  switch (shape.kind) {
    case "rectangle":
    case "zone": {
      const x = Math.min(first.x, last.x);
      const y = Math.min(first.y, last.y);
      const w = Math.abs(last.x - first.x);
      const h = Math.abs(last.y - first.y);
      if (shape.fillOpacity) {
        ctx.globalAlpha = shape.fillOpacity;
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
      }
      ctx.strokeRect(x, y, w, h);
      break;
    }
    case "circle":
    case "spotlight":
    case "player_ring": {
      const radius = Math.hypot(last.x - first.x, last.y - first.y) || size.height * 0.03;
      ctx.beginPath();
      ctx.ellipse(first.x, first.y, radius, radius * 0.45, 0, 0, Math.PI * 2);
      if (shape.fillOpacity) {
        ctx.globalAlpha = shape.fillOpacity;
        ctx.fill();
        ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
      }
      ctx.stroke();
      break;
    }
    case "curved_arrow":
    case "arrow":
    case "line":
    case "measurement": {
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      if (shape.kind === "curved_arrow" && px.length >= 3) {
        for (let i = 1; i < px.length - 1; i += 1) {
          const cur = px[i]!;
          const next = px[i + 1]!;
          ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + next.x) / 2, (cur.y + next.y) / 2);
        }
        ctx.lineTo(last.x, last.y);
      } else {
        for (const point of px.slice(1)) ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
      if (shape.kind === "arrow" || shape.kind === "curved_arrow") {
        const prev = px[px.length - 2] ?? first;
        const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
        const head = Math.max(10, shape.width * 3.2);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(
          last.x - head * Math.cos(angle - Math.PI / 7),
          last.y - head * Math.sin(angle - Math.PI / 7),
        );
        ctx.lineTo(
          last.x - head * Math.cos(angle + Math.PI / 7),
          last.y - head * Math.sin(angle + Math.PI / 7),
        );
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "text": {
      ctx.setLineDash([]);
      ctx.font = `600 ${Math.max(12, shape.width * 6)}px system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.fillText(shape.label ?? "", first.x, first.y);
      break;
    }
  }
  ctx.restore();
}

/** Removes masked player pixels from a layer so players stay in front. */
function punchOutPlayers(
  layer: CanvasRenderingContext2D,
  masks: readonly PlayerInstanceMask[],
  size: { width: number; height: number },
): void {
  if (masks.length === 0) return;
  const stencil = surface(size.width, size.height);
  const sctx = stencil.getContext("2d");
  if (!sctx) return;

  for (const mask of masks) {
    const buffer = surface(mask.width, mask.height);
    const bctx = buffer.getContext("2d");
    if (!bctx) continue;
    const image = bctx.createImageData(mask.width, mask.height);
    for (let i = 0; i < mask.alpha.length; i += 1) {
      image.data[i * 4 + 3] = mask.alpha[i]!;
    }
    bctx.putImageData(image, 0, 0);
    sctx.drawImage(buffer, 0, 0, size.width, size.height);
  }

  layer.save();
  layer.globalCompositeOperation = "destination-out";
  layer.drawImage(stencil, 0, 0);
  layer.restore();
}

export function createCanvasTelestrationEngine(): TelestrationEngine {
  return {
    id: "canvas-telestration",
    compositeOrder() {
      return COMPOSITE_ORDER;
    },
    draw(target, request: CompositeRequest): Result<void> {
      const { size, scene, timeSeconds, masks, occlusionEnabled } = request;
      if (size.width <= 0 || size.height <= 0) {
        return fail(new StudioError("video", "Bad canvas size", "The drawing area is not ready."));
      }
      target.clearRect(0, 0, size.width, size.height);

      const byLayer = (layer: RenderLayer) =>
        scene.shapes.filter((shape) => shape.layer === layer && visibleAt(shape, timeSeconds));

      // 2) ground annotations, then 3/4) player foreground preserved by punch-out
      const ground = surface(size.width, size.height);
      const gctx = ground.getContext("2d");
      if (!gctx) {
        return fail(new StudioError("video", "No 2D context", "The drawing area is not ready."));
      }
      for (const shape of byLayer("behind_players")) strokeShape(gctx, shape, timeSeconds, size);
      if (occlusionEnabled) punchOutPlayers(gctx, masks, size);
      target.drawImage(ground, 0, 0);

      // 5) above-player annotations, 6) screen-space text
      for (const shape of byLayer("above_players")) strokeShape(target, shape, timeSeconds, size);
      for (const shape of byLayer("screen_space")) strokeShape(target, shape, timeSeconds, size);
      return ok(undefined);
    },
  };
}
