import { Shape } from "react-konva";
import type Konva from "konva";
import { bloomPasses, type SpotlightShape } from "./materials";

type Ctx = CanvasRenderingContext2D;

export function lightColor(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const n = Number.parseInt(full.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.min(1, Math.max(0, alpha))})`;
}

interface NeonProps {
  /** Flat x,y list in the object's own pixels. */
  points: readonly number[];
  color: string;
  width: number;
  /** 0..1 halo strength. */
  glow: number;
  /** Width of the white-hot centre as a share of the tube; 0 = none. */
  core?: number;
  closed?: boolean;
  opacity?: number;
}

/**
 * A tube of light: a soft additive halo, the saturated tube and a white-hot
 * centre. Drawn with plain strokes so it looks the same in every desktop
 * webview and in the exported video.
 */
export function NeonLine({ points, color, width, glow, core = 0.34, closed = false, opacity = 1 }: NeonProps) {
  const draw = (context: Konva.Context) => {
    if (points.length < 4 || opacity <= 0) return;
    const c = context._context as Ctx;
    const base = c.globalAlpha * opacity;
    const trace = () => {
      c.beginPath();
      c.moveTo(points[0]!, points[1]!);
      for (let i = 2; i + 1 < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
      if (closed) c.closePath();
    };
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = color;
    c.globalCompositeOperation = "lighter";
    for (const pass of bloomPasses(width, glow)) {
      c.globalAlpha = base * pass.alpha;
      c.lineWidth = pass.width;
      trace();
      c.stroke();
    }
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = base;
    c.lineWidth = width;
    trace();
    c.stroke();
    if (core > 0) {
      c.strokeStyle = "#ffffff";
      c.globalAlpha = base * 0.92;
      c.lineWidth = Math.max(1, width * core);
      trace();
      c.stroke();
    }
    c.restore();
  };
  return <Shape sceneFunc={draw} listening={false} />;
}

/** Pool of light on the grass: brightest in the middle, fading to nothing with no visible edge. */
export function paintPool(c: Ctx, shape: SpotlightShape, color: string, strength: number): void {
  const reach = shape.rx * 1.25;
  c.save();
  c.translate(shape.cx, shape.cy);
  c.scale(1, shape.ry / Math.max(1, shape.rx));
  c.globalCompositeOperation = "lighter";
  const light = c.createRadialGradient(0, 0, 0, 0, 0, reach);
  light.addColorStop(0, lightColor("#ffffff", strength * 0.8));
  light.addColorStop(0.3, lightColor(color, strength * 0.62));
  light.addColorStop(0.62, lightColor(color, strength * 0.26));
  light.addColorStop(0.85, lightColor(color, strength * 0.07));
  light.addColorStop(1, lightColor(color, 0));
  c.fillStyle = light;
  c.beginPath();
  c.arc(0, 0, reach, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function conePath(c: Ctx, shape: SpotlightShape, widen: number, topWiden: number): void {
  const top = shape.top * topWiden;
  c.beginPath();
  c.moveTo(shape.cx - top, 0);
  c.lineTo(shape.cx + top, 0);
  c.lineTo(shape.cx + shape.rx * widen, shape.cy);
  c.ellipse(shape.cx, shape.cy, shape.rx * widen, shape.ry * widen, 0, 0, Math.PI);
  c.closePath();
}

/** Beam of light through the air: nested soft cones, denser towards the grass, white in the middle. */
export function paintBeam(c: Ctx, shape: SpotlightShape, color: string, strength: number, glow: number): void {
  const layers = 7;
  const bottom = shape.cy + shape.ry;
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < layers; i += 1) {
    const k = i / (layers - 1);
    const alpha = strength * 0.17 * (0.55 + 0.75 * glow);
    const tone = k > 0.7 ? "#ffffff" : color;
    const fill = c.createLinearGradient(0, 0, 0, bottom);
    for (let step = 0; step <= 5; step += 1) {
      const t = step / 5;
      fill.addColorStop(t, lightColor(tone, alpha * t ** 1.15));
    }
    c.fillStyle = fill;
    conePath(c, shape, 1.12 - 0.72 * k, 1.3 - 0.9 * k);
    c.fill();
  }
  c.restore();
}

/** Clears the darkness where a spotlight shines: its pool and its beam, with soft borders. */
export function paintDimHole(c: Ctx, shape: SpotlightShape, phase: number): void {
  const p = Math.min(1, Math.max(0, phase));
  if (p <= 0) return;
  c.save();
  c.globalCompositeOperation = "destination-out";
  c.save();
  c.translate(shape.cx, shape.cy);
  c.scale(1, shape.ry / Math.max(1, shape.rx));
  const reach = shape.rx * 1.25;
  const hole = c.createRadialGradient(0, 0, 0, 0, 0, reach);
  hole.addColorStop(0, `rgba(0,0,0,${p})`);
  hole.addColorStop(0.5, `rgba(0,0,0,${p})`);
  hole.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = hole;
  c.beginPath();
  c.arc(0, 0, reach, 0, Math.PI * 2);
  c.fill();
  c.restore();
  const layers = 6;
  for (let i = 0; i < layers; i += 1) {
    const k = i / (layers - 1);
    const fade = c.createLinearGradient(0, 0, 0, shape.cy);
    fade.addColorStop(0, "rgba(0,0,0,0)");
    fade.addColorStop(0.2, `rgba(0,0,0,${0.3 * p})`);
    fade.addColorStop(1, `rgba(0,0,0,${0.3 * p})`);
    c.fillStyle = fade;
    conePath(c, shape, 1.02 - 0.45 * k, 1.5 - 0.7 * k);
    c.fill();
  }
  c.restore();
}

/** The spotlight's light itself (beam and pool), in the object's own pixels. */
export function SpotlightLight({ shape, color, strength, glow }: { shape: SpotlightShape; color: string; strength: number; glow: number }) {
  const draw = (context: Konva.Context) => {
    const c = context._context as Ctx;
    const base = c.globalAlpha;
    paintBeam(c, shape, color, strength * base, glow);
    paintPool(c, shape, color, strength * base);
  };
  return <Shape sceneFunc={draw} listening={false} />;
}
