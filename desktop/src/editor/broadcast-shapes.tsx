import { useMemo } from "react";
import { Group, Ellipse, Line, Path, Rect, Shape, Text } from "react-konva";
import { cameraSquash, partialPath } from "./presentation";
import type Konva from "konva";
import type { Annotation, Point } from "../core/contracts/telestration-engine";
import { arcAt, ellipseArc, groundArrowOutline, perspectiveRow, ribbonOutline, ringSegments, splitPlayerTag } from "./geometry";

const BROADCAST = new Set(["lofted_arrow", "ribbon_arrow", "chevron_arrow", "ring", "player_tag", "pitch_text", "neon_ring", "disc_ring", "arrow_3d", "zone_3d", "spotlight", "formation"]);
export const isBroadcastKind = (kind: string) => BROADCAST.has(kind);

function tint(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const n = Number.parseInt(full.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.min(1, Math.max(0, alpha))})`;
}

/** The colour made darker (factor below 1) or lighter towards white (above 1). */
function shade(hex: string, factor: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const n = Number.parseInt(full.slice(0, 6), 16);
  const mix = (value: number) => Math.round(factor <= 1 ? value * factor : value + (255 - value) * Math.min(1, factor - 1));
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

/** How much the camera squeezes the pitch up-down in a typical broadcast shot. */
const GROUND_SQUASH = 0.5;

interface ShapeProps {
  a: Annotation;
  W: number;
  H: number;
  selected: boolean;
  phase?: number;
}

/** Broadcast-style graphics: flight arcs with ground shadows, tapered arrows, 3D rings, tags and pitch text. */
export function BroadcastShape({ a, W, H, selected, phase = 1 }: ShapeProps) {
  const s = a.style;
  const sw = s.strokeWidth;
  const head = s.headSize ?? sw * 5;
  const squash = cameraSquash(s.cameraTilt ?? 30);
  const shadow = { shadowColor: "#000000", shadowBlur: s.shadowBlur ?? sw * 2, shadowOpacity: s.shadowOpacity ?? 0.4, shadowOffsetX: s.shadowX ?? 0, shadowOffsetY: s.shadowY ?? 4 };
  const glowColor = selected ? "#38bdf8" : s.stroke;
  const px = (p: Point) => ({ x: p.x * W, y: p.y * H });

  if (a.kind === "lofted_arrow") {
    const start = px(a.points[0]!), apex = px(a.points[1] ?? a.points[0]!), end = px(a.points[a.points.length - 1]!);
    const flight = Array.from({ length: 33 }, (_, i) => arcAt(start, apex, end, i / 32));
    const outline = ribbonOutline(flight, sw * 0.7, sw * 1.9, head, head * 0.92);
    return (
      <>
        {/* Where the ball travels over the ground, and where it lands. */}
        <Line points={[start.x, start.y, end.x, end.y]} stroke="#000000" opacity={s.shadowOpacity ?? 0.34} strokeWidth={sw * 1.2} lineCap="round" {...shadow} listening={false} />
        <Ellipse x={end.x} y={end.y} radiusX={sw * 3.4} radiusY={sw * 2.7 * squash} fill={tint("#000000", s.shadowOpacity ?? 0.36)} listening={false} />
        <Line
          points={outline}
          closed
          fillLinearGradientStartPoint={start}
          fillLinearGradientEndPoint={end}
          fillLinearGradientColorStops={[0, tint(s.stroke, 0.35), 0.55, tint(s.stroke, 0.9), 1, s.stroke]}
          stroke={tint("#ffffff", 0.35)}
          strokeWidth={1}
          shadowColor={glowColor}
          shadowBlur={sw * 2.2}
          shadowOpacity={0.75}
          hitStrokeWidth={14}
        />
      </>
    );
  }

  if (a.kind === "ribbon_arrow") {
    const start = px(a.points[0]!), end = px(a.points[a.points.length - 1]!);
    const outline = ribbonOutline([start, { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, end], sw * 0.4, sw * 2.2, head, head * 0.96);
    return (
      <Line
        points={outline}
        closed
        fillLinearGradientStartPoint={start}
        fillLinearGradientEndPoint={end}
        fillLinearGradientColorStops={[0, tint(s.stroke, 0.05), 0.45, tint(s.stroke, 0.75), 1, s.stroke]}
        shadowColor={glowColor}
        shadowBlur={sw * 2}
        shadowOpacity={0.7}
        hitStrokeWidth={14}
      />
    );
  }

  if (a.kind === "chevron_arrow") {
    const start = px(a.points[0]!), end = px(a.points[a.points.length - 1]!);
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const ux = (end.x - start.x) / (length || 1), uy = (end.y - start.y) / (length || 1);
    const size = sw * 2.4;
    const count = Math.max(1, Math.floor(length / (sw * 3.4)));
    const chevron = (at: number, scale: number) => {
      const cx = start.x + ux * at, cy = start.y + uy * at;
      const bx = cx - ux * size * scale, by = cy - uy * size * scale;
      return [bx - uy * size * scale, by + ux * size * scale, cx, cy, bx + uy * size * scale, by - ux * size * scale];
    };
    return (
      <>
        <Line points={[start.x, start.y, end.x, end.y]} stroke="rgba(0,0,0,0.001)" strokeWidth={size * 2} hitStrokeWidth={Math.max(18, size * 2)} />
        {Array.from({ length: count }, (_, i) => {
          const last = i === count - 1;
          return (
            <Line
              key={i}
              points={chevron(last ? length : ((i + 1) / count) * length, last ? 1.5 : 1)}
              stroke={s.stroke}
              strokeWidth={last ? sw * 1.5 : sw}
              opacity={0.3 + 0.7 * ((i + 1) / count)}
              lineCap="round"
              lineJoin="round"
              shadowColor={glowColor}
              shadowBlur={last ? sw * 2 : 0}
              shadowOpacity={0.8}
              listening={false}
            />
          );
        })}
      </>
    );
  }

  if (a.kind === "arrow_3d") {
    // A solid arrow lying on the grass: soft shadow, dark side wall, lit top face.
    const start = px(a.points[0]!), end = px(a.points[a.points.length - 1]!);
    const top = groundArrowOutline(start, end, sw * 2.6, head, head * 0.95, squash);
    const thickness = Math.max(2, Math.round(sw * (0.5 + 1.6 * (s.depth ?? 0.5))));
    const lower = (dy: number) => top.map((value, i) => (i % 2 ? value + dy : value));
    return (
      <>
        <Line points={lower(thickness + sw * 0.9)} closed fill={tint("#000000", s.shadowOpacity ?? 0.4)} {...shadow} listening={false} />
        {Array.from({ length: thickness }, (_, i) => (
          <Line key={i} points={lower(thickness - i)} closed fill={shade(s.stroke, 0.42 + 0.12 * (i / thickness))} listening={false} />
        ))}
        <Line
          points={top}
          closed
          fillLinearGradientStartPoint={start}
          fillLinearGradientEndPoint={end}
          fillLinearGradientColorStops={[0, shade(s.stroke, 0.8), 0.6, s.stroke, 1, shade(s.stroke, 1.35)]}
          stroke={selected ? "#38bdf8" : tint("#ffffff", 0.55)}
          strokeWidth={1.2}
          lineJoin="round"
          hitStrokeWidth={14}
        />
      </>
    );
  }

  if (a.kind === "zone_3d") {
    // A marked area with see-through walls rising from its edges.
    const floor = a.points.map(px);
    const flat = floor.flatMap((p) => [p.x, p.y]);
    const height = H * (0.025 + 0.11 * (s.depth ?? 0.5));
    const edges = floor.map((p, i) => [p, floor[(i + 1) % floor.length]!] as const).sort((e1, e2) => e1[0].y + e1[1].y - (e2[0].y + e2[1].y));
    const wall = Math.min(0.85, 0.3 + s.fillOpacity);
    return (
      <>
        <Line points={flat} closed fill={tint(s.stroke, s.fillOpacity)} stroke={s.stroke} strokeWidth={Math.max(1.5, sw * 0.6)} lineJoin="round" hitStrokeWidth={14} shadowColor={glowColor} shadowBlur={sw * 2} shadowOpacity={0.7} />
        {a.points.length >= 3 && edges.map(([p, q], i) => {
          const base = Math.max(p.y, q.y);
          return (
            <Line
              key={i}
              points={[p.x, p.y, q.x, q.y, q.x, q.y - height, p.x, p.y - height]}
              closed
              fillLinearGradientStartPoint={{ x: 0, y: base }}
              fillLinearGradientEndPoint={{ x: 0, y: base - height }}
              fillLinearGradientColorStops={[0, tint(s.stroke, wall), 0.55, tint(s.stroke, wall * 0.35), 1, tint(s.stroke, 0)]}
              listening={false}
            />
          );
        })}
        {a.points.length >= 3 && floor.map((p, i) => (
          <Line key={`post-${i}`} points={[p.x, p.y, p.x, p.y - height * 0.8]} stroke={tint(shade(s.stroke, 1.4), 1)} opacity={0.55} strokeWidth={1.4} listening={false} />
        ))}
      </>
    );
  }

  if (a.kind === "formation") {
    const points = a.points.map(px);
    const path = partialPath(points, phase);
    const ring = Math.max(12, sw * 3.5);
    return <>
      {points.length >= 3 && s.formationFill !== false && <Line points={points.flatMap(p => [p.x, p.y])} closed fill={tint(s.stroke, s.fillOpacity * phase)} listening={false} />}
      <Line points={path.flatMap(p => [p.x, p.y])} stroke="#05090d" strokeWidth={sw + 3} opacity={0.65} lineJoin="round" listening={false} />
      <Line points={path.flatMap(p => [p.x, p.y])} stroke={s.stroke} strokeWidth={sw} lineCap="round" lineJoin="round" hitStrokeWidth={16} />
      {points.map((p, i) => <Group key={i} opacity={Math.min(1, Math.max(0, phase * points.length - i))} listening={false}>
        <Ellipse x={p.x} y={p.y + 3} radiusX={ring + 2} radiusY={ring * squash + 2} stroke="#0a0f14" strokeWidth={5} />
        <Ellipse x={p.x} y={p.y} radiusX={ring} radiusY={ring * squash} stroke={s.stroke} strokeWidth={3} />
        <Line points={ellipseArc(p.x, p.y, ring, ring * squash, 0, Math.PI, 16)} stroke="#ffffff" strokeWidth={1.4} opacity={0.8} />
        {a.playerLabels?.[i] && <Text x={p.x - 85} y={p.y - ring * squash - 28} width={170} text={a.playerLabels[i]} fontSize={12} fontStyle="bold" align="center" fill="#ffffff" shadowColor="#000000" shadowBlur={3} shadowOpacity={1} />}
      </Group>)}
      {points.slice(1).map((p, i) => {
        const label = a.edgeLabels?.[i];
        if (!label) return null;
        const q = points[i], x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
        const width = Math.max(42, label.length * 7 + 14);
        return <Group key={i} x={x} y={y} opacity={phase} listening={false}><Rect x={-width / 2} y={-10} width={width} height={20} cornerRadius={4} fill="#0a0f14" stroke={tint(s.stroke, 0.65)} strokeWidth={1} /><Text x={-width / 2} y={-10} width={width} height={20} text={label} fontSize={11} fill="#ffffff" align="center" verticalAlign="middle" /></Group>;
      })}
    </>;
  }

  if (!("box" in a)) return null;
  const w = a.box.width * W;
  const h = a.box.height * H;

  if (a.kind === "ring") {
    const rx = w / 2, ry = h / 2 * (s.cameraTilt == null ? 1 : squash / 0.5);
    const band = Math.max(3, sw * 1.5);
    const dash = s.dash === "dashed" ? [rx * 0.62, rx * 0.2] : s.dash === "dotted" ? [band * 0.9, band * 1.3] : undefined;
    return (
      <>
        <Ellipse
          x={rx}
          y={ry}
          radiusX={rx}
          radiusY={ry}
          fillRadialGradientStartPoint={{ x: 0, y: 0 }}
          fillRadialGradientEndPoint={{ x: 0, y: 0 }}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={Math.max(rx, 1)}
          fillRadialGradientColorStops={[0, tint(s.stroke, 0), 0.6, tint(s.stroke, s.fillOpacity * 0.5), 1, tint(s.stroke, s.fillOpacity)]}
          stroke={s.stroke}
          strokeWidth={band}
          dash={dash}
          strokeScaleEnabled={false}
          shadowColor={glowColor}
          shadowBlur={band * 2.4}
          shadowOpacity={0.9}
        />
        <Ellipse x={rx} y={ry} radiusX={rx * 0.7} radiusY={ry * 0.7} stroke={tint(s.stroke, 0.55)} strokeWidth={Math.max(1.5, band * 0.4)} strokeScaleEnabled={false} listening={false} />
        {/* Brighter front edge: the side of the ring nearest the camera. */}
        <Path data={`M ${rx * 0.12} ${ry * 1.32} A ${rx} ${ry} 0 0 0 ${rx * 1.88} ${ry * 1.32}`} stroke="rgba(255,255,255,0.6)" strokeWidth={Math.max(1.5, band * 0.38)} lineCap="round" strokeScaleEnabled={false} listening={false} />
      </>
    );
  }

  if (a.kind === "neon_ring") {
    // Broken ring of light around a player: thicker and brighter on the side nearest the camera.
    const rx = w / 2, ry = h / 2 * (s.cameraTilt == null ? 1 : squash / 0.5);
    const band = Math.max(3, sw * 1.3);
    const count = s.dash === "solid" ? 4 : s.dash === "dashed" ? 8 : 16;
    return (
      <>
        <Ellipse
          x={rx}
          y={ry}
          radiusX={rx}
          radiusY={ry}
          fillRadialGradientStartPoint={{ x: 0, y: 0 }}
          fillRadialGradientEndPoint={{ x: 0, y: 0 }}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={Math.max(rx, 1)}
          fillRadialGradientColorStops={[0, tint(s.stroke, 0), 0.7, tint(s.stroke, s.fillOpacity * 0.45), 1, tint(s.stroke, s.fillOpacity * 0.9)]}
          stroke={tint(s.stroke, 0.22)}
          strokeWidth={band * 2.6}
          strokeScaleEnabled={false}
        />
        {ringSegments(count, 0.24).map(([from, to], i) => {
          const near = 0.5 + 0.5 * Math.sin((from + to) / 2);
          const points = ellipseArc(rx, ry, rx, ry, from, to, 14);
          return [
            <Line key={`g${i}`} points={points} stroke={s.stroke} strokeWidth={band * (0.6 + 0.55 * near)} lineCap="round" strokeScaleEnabled={false} shadowColor={glowColor} shadowBlur={band * 3} shadowOpacity={0.95} listening={false} />,
            <Line key={`c${i}`} points={points} stroke="#ffffff" opacity={0.55 + 0.4 * near} strokeWidth={Math.max(1, band * (0.2 + 0.18 * near))} lineCap="round" strokeScaleEnabled={false} listening={false} />,
          ];
        })}
        <Ellipse x={rx} y={ry} radiusX={rx * 0.74} radiusY={ry * 0.74} stroke={tint(s.stroke, 0.6)} strokeWidth={Math.max(1, band * 0.3)} dash={[band * 0.7, band * 1.1]} strokeScaleEnabled={false} listening={false} />
      </>
    );
  }

  if (a.kind === "disc_ring") {
    // A raised ring with real thickness: shadow on the grass, dark outer wall, lit top.
    const rx = w / 2, ry = h / 2 * (s.cameraTilt == null ? 1 : squash / 0.5);
    const band = Math.max(3, sw * 1.5);
    const thickness = Math.max(3, ry * (0.12 + 0.5 * (s.depth ?? 0.5)));
    const front = ellipseArc(rx, ry, rx, ry, 0, Math.PI, 28);
    const frontLow = ellipseArc(rx, ry + thickness, rx, ry, Math.PI, 0, 28);
    return (
      <>
        <Ellipse x={rx} y={ry + thickness * 1.25} radiusX={rx * 1.04} radiusY={ry * 1.04} fill="rgba(0,0,0,0.38)" shadowColor="#000000" shadowBlur={band * 2.5} shadowOpacity={0.7} listening={false} />
        <Line
          points={[...front, ...frontLow]}
          closed
          fillLinearGradientStartPoint={{ x: 0, y: 0 }}
          fillLinearGradientEndPoint={{ x: w, y: 0 }}
          fillLinearGradientColorStops={[0, shade(s.stroke, 0.32), 0.45, shade(s.stroke, 0.62), 1, shade(s.stroke, 0.28)]}
          listening={false}
        />
        <Ellipse
          x={rx}
          y={ry}
          radiusX={rx}
          radiusY={ry}
          fillRadialGradientStartPoint={{ x: 0, y: 0 }}
          fillRadialGradientEndPoint={{ x: 0, y: 0 }}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={Math.max(rx, 1)}
          fillRadialGradientColorStops={[0, tint(s.stroke, s.fillOpacity * 0.3), 0.72, tint(s.stroke, s.fillOpacity), 0.74, s.stroke, 1, shade(s.stroke, 1.25)]}
          stroke={selected ? "#38bdf8" : shade(s.stroke, 1.5)}
          strokeWidth={1.4}
          strokeScaleEnabled={false}
        />
        <Ellipse x={rx} y={ry} radiusX={rx * 0.73} radiusY={ry * 0.73} stroke={shade(s.stroke, 0.45)} strokeWidth={Math.max(1, band * 0.3)} strokeScaleEnabled={false} listening={false} />
        <Line points={ellipseArc(rx, ry + thickness, rx, ry, Math.PI * 0.2, Math.PI * 0.8, 16)} stroke={tint("#ffffff", 0.35)} strokeWidth={1} listening={false} />
      </>
    );
  }

  if (a.kind === "spotlight") {
    // A beam of light from above landing in a bright pool on the grass.
    const baseY = h * 0.88;
    const ry = Math.max(4, Math.min(h * 0.12, w * 0.44 * squash));
    const strength = Math.max(0.18, Math.min(1, s.fillOpacity * 2));
    return (
      <>
        <Line
          points={[w * 0.43, 0, w * 0.57, 0, w, baseY, 0, baseY]}
          closed
          fillLinearGradientStartPoint={{ x: 0, y: 0 }}
          fillLinearGradientEndPoint={{ x: 0, y: baseY }}
          fillLinearGradientColorStops={[0, tint(s.stroke, 0), 0.35, tint(s.stroke, strength * 0.22), 1, tint(s.stroke, strength * 0.6)]}
        />
        <Line
          points={[w * 0.475, 0, w * 0.525, 0, w * 0.74, baseY, w * 0.26, baseY]}
          closed
          fillLinearGradientStartPoint={{ x: 0, y: 0 }}
          fillLinearGradientEndPoint={{ x: 0, y: baseY }}
          fillLinearGradientColorStops={[0, tint("#ffffff", 0), 0.4, tint("#ffffff", strength * 0.12), 1, tint("#ffffff", strength * 0.42)]}
          listening={false}
        />
        <Ellipse
          x={w / 2}
          y={baseY}
          radiusX={w / 2}
          radiusY={ry}
          fillRadialGradientStartPoint={{ x: 0, y: 0 }}
          fillRadialGradientEndPoint={{ x: 0, y: 0 }}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={Math.max(1, w / 2)}
          fillRadialGradientColorStops={[0, tint("#ffffff", strength * 0.75), 0.45, tint(s.stroke, strength * 0.7), 0.8, tint(s.stroke, strength * 0.15), 1, tint(s.stroke, 0)]}
          stroke={tint(s.stroke, 0.18)}
          strokeWidth={0.5}
          dash={s.dash === "solid" ? undefined : [sw * 3, sw * 2]}
          strokeScaleEnabled={false}
          shadowColor={glowColor}
          shadowBlur={sw * 3}
          shadowOpacity={0.9}
        />
      </>
    );
  }

  if (a.kind === "player_tag") {
    const { number, name } = splitPlayerTag(a.text ?? "");
    const chip = number ? h * 1.25 : 0;
    const pointer = h * 0.42;
    return (
      <>
        <Line points={[w / 2 - pointer * 0.7, h - 0.5, w / 2 + pointer * 0.7, h - 0.5, w / 2, h + pointer]} closed fill="rgba(9,13,20,0.92)" listening={false} />
        <Rect width={w} height={h} cornerRadius={3} fill="rgba(9,13,20,0.92)" stroke={selected ? "#38bdf8" : tint(s.stroke, 0.9)} strokeWidth={1.5} strokeScaleEnabled={false} shadowColor="#000000" shadowBlur={8} shadowOpacity={0.5} />
        {number && <Rect width={chip} height={h} cornerRadius={[3, 0, 0, 3]} fill={s.stroke} listening={false} />}
        {number && <Text width={chip} height={h} text={number} fontSize={Math.max(9, h * 0.62)} fontStyle="bold" fill="#0a0f14" align="center" verticalAlign="middle" listening={false} />}
        <Text x={chip} width={Math.max(1, w - chip)} height={h} padding={Math.max(3, h * 0.2)} text={name.toUpperCase()} fontSize={Math.max(9, h * 0.5)} fontStyle="bold" letterSpacing={0.6} fill="#ffffff" align="center" verticalAlign="middle" wrap="none" ellipsis listening={false} />
      </>
    );
  }

  if (a.kind === "pitch_text") {
    return (
      <>
        <Rect width={w} height={h} fill="rgba(0,0,0,0.001)" stroke={selected ? "#38bdf8" : undefined} strokeWidth={1} dash={[3, 3]} strokeScaleEnabled={false} />
        <PitchText text={(a.text ?? "").toUpperCase()} width={w} height={h} color={s.stroke} depth={s.cameraTilt == null ? s.depth ?? 0.6 : (1 - squash) * 1.2} />
      </>
    );
  }
  return null;
}

/** Letters painted once at double size, then laid on the pitch row by row. */
function letterPlate(text: string, width: number, height: number, fill: string | CanvasGradient | ((context: CanvasRenderingContext2D, h: number) => CanvasGradient)): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, Math.round(width * 2));
  canvas.height = Math.max(2, Math.round(height * 2));
  const context = canvas.getContext("2d");
  if (!context || !text) return canvas;
  const size = canvas.height * 0.86;
  context.font = `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  context.textBaseline = "middle";
  context.textAlign = "center";
  const measured = context.measureText(text).width || 1;
  const fit = Math.min(1, (canvas.width * 0.96) / measured);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(fit, 1);
  context.fillStyle = typeof fill === "function" ? fill(context, canvas.height) : fill;
  context.fillText(text, 0, canvas.height * 0.03);
  return canvas;
}

/**
 * Text that lies on the grass: far letters' tops are narrower than their feet
 * (real foreshortening, row by row), with a dark thickness underneath.
 */
function PitchText({ text, width, height, color, depth }: { text: string; width: number; height: number; color: string; depth: number }) {
  const plates = useMemo(() => {
    if (typeof document === "undefined") return null;
    const face = letterPlate(text, width, height, (context, h) => {
      const gradient = context.createLinearGradient(0, -h / 2, 0, h / 2);
      gradient.addColorStop(0, shade(color, 0.78));
      gradient.addColorStop(0.55, color);
      gradient.addColorStop(1, shade(color, 1.3));
      return gradient;
    });
    return { face, side: letterPlate(text, width, height, shade(color, 0.22)) };
  }, [text, width, height, color]);
  const thickness = Math.max(2, Math.round(height * (0.05 + 0.07 * depth)));
  const draw = (context: Konva.Context) => {
    if (!plates) return;
    const native = context._context;
    const rows = plates.face.height;
    const band = 2;
    const rowHeight = (height / rows) * band;
    const lay = (plate: HTMLCanvasElement, dy: number) => {
      for (let row = 0; row < rows; row += band) {
        const t = row / Math.max(1, rows - 1);
        const at = perspectiveRow(t, width, height, depth);
        native.drawImage(plate, 0, row, plate.width, band, at.x, t * (height - rowHeight) + dy, at.width, rowHeight + 0.6);
      }
    };
    native.save();
    native.globalAlpha *= 0.4;
    lay(plates.side, thickness * 2.2);
    native.restore();
    for (let i = thickness; i >= 1; i -= 1) lay(plates.side, i);
    lay(plates.face, 0);
  };
  return <Shape sceneFunc={draw} listening={false} />;
}
