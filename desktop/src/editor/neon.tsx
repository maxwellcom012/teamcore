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

/** A column of light standing on its pool: straight sides, rounded front at the grass. */
function columnPath(c: Ctx, shape: SpotlightShape, widen: number): void {
  const rx = shape.rx * widen, ry = shape.ry * widen;
  c.beginPath();
  c.moveTo(shape.cx - rx, 0);
  c.lineTo(shape.cx + rx, 0);
  c.lineTo(shape.cx + rx, shape.cy);
  c.ellipse(shape.cx, shape.cy, rx, ry, 0, 0, Math.PI);
  c.closePath();
}

/**
 * Column of light around a player: nested soft columns (brighter in the middle),
 * fading to nothing at the top, with a band of light rising through it while it moves.
 */
export function paintBeam(c: Ctx, shape: SpotlightShape, color: string, strength: number, glow: number, phase: number | null = null): void {
  const layers = 8;
  const bottom = shape.cy + shape.ry;
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < layers; i += 1) {
    const k = i / (layers - 1);
    // Outer columns are faint so the sides melt away; the middle carries the light.
    const alpha = strength * 0.11 * (0.6 + 0.7 * glow) * (0.3 + 0.7 * k);
    const tone = k > 0.75 ? "#ffffff" : color;
    const fill = c.createLinearGradient(0, 0, 0, bottom);
    fill.addColorStop(0, lightColor(tone, 0));
    fill.addColorStop(0.12, lightColor(tone, 0));
    fill.addColorStop(0.5, lightColor(tone, alpha * 0.6));
    fill.addColorStop(0.85, lightColor(tone, alpha));
    fill.addColorStop(1, lightColor(tone, alpha * 1.3));
    c.fillStyle = fill;
    columnPath(c, shape, 1 - 0.68 * k);
    c.fill();
  }
  if (phase != null) {
    const at = 1 - phase, power = strength * 0.2 * Math.sin(Math.PI * phase);
    const band = c.createLinearGradient(0, 0, 0, bottom);
    band.addColorStop(Math.max(0, at - 0.14), lightColor("#ffffff", 0));
    band.addColorStop(Math.min(1, Math.max(0, at)), lightColor("#ffffff", power));
    band.addColorStop(Math.min(1, at + 0.14), lightColor("#ffffff", 0));
    c.fillStyle = band;
    columnPath(c, shape, 1);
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
    columnPath(c, shape, 1.04 - 0.4 * k);
    c.fill();
  }
  c.restore();
}

/** The spotlight's light itself (column, pool and the bright rim where it meets the grass), in the object's own pixels. */
export function SpotlightLight({ shape, color, strength, glow, phase = null }: { shape: SpotlightShape; color: string; strength: number; glow: number; phase?: number | null }) {
  const draw = (context: Konva.Context) => {
    const c = context._context as Ctx;
    const base = c.globalAlpha;
    paintBeam(c, shape, color, strength * base, glow, phase);
    paintPool(c, shape, color, strength * base * 0.85);
    c.save();
    c.globalAlpha = base * Math.min(1, strength * 1.5);
    c.lineWidth = Math.max(1.5, shape.rx * 0.035);
    c.strokeStyle = "rgba(255,255,255,0.35)";
    c.beginPath(); c.ellipse(shape.cx, shape.cy, shape.rx, shape.ry, 0, Math.PI, Math.PI * 2); c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.92)";
    c.shadowColor = color; c.shadowBlur = 8 + 10 * glow;
    c.beginPath(); c.ellipse(shape.cx, shape.cy, shape.rx, shape.ry, 0, 0, Math.PI); c.stroke();
    c.restore();
  };
  return <Shape sceneFunc={draw} listening={false} />;
}
