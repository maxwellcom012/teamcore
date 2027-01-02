import { useMemo } from "react";
import type { MotionPose } from "../core/motion/evaluate";
import { poseTransform } from "./motion";
import { Group, Ellipse, Line, Path, Rect, Shape, Text } from "react-konva";
import { cameraSquash, easeBack, easeOut, partialPath } from "./presentation";
import type Konva from "konva";
import type { Annotation, Box, BoxAnnotation, Point } from "../core/contracts/telestration-engine";
import { formatMetres, groundCircle, groundRibbon, localSquash, toPitch, toImage, metresBetween, measuredBetween, metresPerWidth, type PitchView } from "./pitch-calibration";
import { bandLayout, flow, loopPhase, ripple, ringSpin, swell, DEFAULT_GLOW, dimLevel, markerLayout, ringLayout, spotlightShape, sweptSegments, type RenderPart, type SpotlightShape } from "./materials";
import { NeonLine, paintDimHole, SpotlightLight } from "./neon";
import { arcAt, ellipseArc, groundArrowOutline, perspectiveRow, ribbonOutline, ringSegments, splitPlayerTag } from "./geometry";

const BROADCAST = new Set(["lofted_arrow", "ribbon_arrow", "chevron_arrow", "ring", "player_tag", "pitch_text", "neon_ring", "disc_ring", "arrow_3d", "zone_3d", "spotlight", "formation", "player_marker"]);
const OWN_MOTION = new Set(["formation", "neon_ring", "ring", "spotlight", "player_marker", "ribbon_arrow", "lofted_arrow", "chevron_arrow", "arrow_3d"]);
/** Kinds that animate their own entrance; the others simply fade in. */
export const hasOwnMotion = (kind: string) => OWN_MOTION.has(kind);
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

interface ShapeProps {
  a: Annotation;
  W: number;
  H: number;
  selected: boolean;
  phase?: number;
  exact?: boolean;
  time?: number;
  /** Pitch reading this object follows; null = manual camera tilt. */
  view?: PitchView | null;
  /** Which part to paint when the graphic is split under and over the players. */
  part?: RenderPart;
}

/** A ring on the grass, in the object's own pixels: flat ellipse without a pitch reading, true projected circle with one. */
interface RingFrame {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Angle of the point nearest the camera. */
  nearAngle: number;
  arc(from: number, to: number, scale?: number, steps?: number): number[];
  /** 0 = far side, 1 = side nearest the camera. */
  near(angle: number): number;
}

const TURN = Math.PI * 2;
const lower = (points: number[], dy: number) => points.map((value, i) => (i % 2 ? value + dy : value));
function reversed(points: number[]): number[] {
  const out: number[] = [];
  for (let i = points.length - 2; i >= 0; i -= 2) out.push(points[i]!, points[i + 1]!);
  return out;
}

function ringFrame(box: Box, at: Point, rx: number, flatRy: number, W: number, H: number, view: PitchView | null): RingFrame {
  const flat: RingFrame = {
    cx: at.x, cy: at.y, rx, ry: flatRy, nearAngle: Math.PI / 2,
    arc: (from, to, scale = 1, steps = 24) => ellipseArc(at.x, at.y, rx * scale, flatRy * scale, from, to, steps),
    near: (angle) => 0.5 + 0.5 * Math.sin(angle),
  };
  if (!view) return flat;
  // The object's group sits at the box corner and may be rotated.
  const turn = (box.rotation * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn);
  const centre = { x: box.x + (at.x * cos - at.y * sin) / W, y: box.y + (at.x * sin + at.y * cos) / H };
  const radius = metresBetween(view, centre, { x: centre.x + rx / W, y: centre.y });
  const ring = radius ? groundCircle(view, centre, radius, 48) : null;
  if (!radius || !ring) return flat;
  const local = (p: Point): [number, number] => {
    const dx = (p.x - box.x) * W, dy = (p.y - box.y) * H;
    return [dx * cos + dy * sin, -dx * sin + dy * cos];
  };
  const points = ring.map(local);
  const ys = points.map((p) => p[1]), xs = points.map((p) => p[0]);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const [cx, cy] = local(centre);
  const half = Math.max(1, (bottom - top) / 2);
  const nearAngle = (ys.indexOf(bottom) / 48) * TURN;
  const arc = (from: number, to: number, scale = 1, steps = 24) => {
    const part = groundCircle(view, centre, radius, steps, from, to, scale);
    return part ? part.flatMap(local) : flat.arc(from, to, scale, steps);
  };
  return {
    cx, cy, rx: Math.max(1, (Math.max(...xs) - Math.min(...xs)) / 2), ry: half, nearAngle, arc,
    near: (angle) => {
      const p = arc(angle, angle, 1, 1);
      return Math.min(1, Math.max(0, 0.5 + (0.5 * ((p[1] ?? cy) - cy)) / half));
    },
  };
}

/** The spotlight's pool and beam in the object's own pixels; on a read pitch the pool is a true circle on the grass. */
export function spotlightGeometry(a: BoxAnnotation, W: number, H: number, view: PitchView | null): SpotlightShape {
  const w = a.box.width * W, h = a.box.height * H;
  const anchor = { x: a.box.x + a.box.width / 2, y: a.box.y + a.box.height * 0.88 };
  const squash = (view ? localSquash(view, anchor, W / Math.max(1, H)) : null) ?? cameraSquash(a.style.cameraTilt ?? 32);
  const shape = spotlightShape(w, h, squash);
  if (!view) return shape;
  const f = ringFrame(a.box, { x: shape.cx, y: shape.cy }, shape.rx, shape.ry, W, H, view);
  return { ...shape, cx: f.cx, cy: f.cy, rx: f.rx, ry: f.ry };
}

/** Darkens the picture around the spotlights, so the lit player stands out; one pass for all of them. */
export function StageDim({ sources, W, H }: { sources: ReadonlyArray<{ a: BoxAnnotation; phase: number; view: PitchView | null; pose?: MotionPose | null }>; W: number; H: number }) {
  const canvas = useMemo(() => (typeof document === "undefined" ? null : document.createElement("canvas")), []);
  const draw = (context: Konva.Context) => {
    const level = dimLevel(sources);
    if (!canvas || level <= 0 || W <= 0 || H <= 0) return;
    const scale = 0.5;
    const cw = Math.max(2, Math.round(W * scale)), ch = Math.max(2, Math.round(H * scale));
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, cw, ch);
    g.fillStyle = `rgba(3, 7, 11, ${level})`;
    g.fillRect(0, 0, cw, ch);
    for (const { a, phase, view, pose } of sources) {
      g.setTransform(scale, 0, 0, scale, 0, 0);
      if (pose) {
        const t = poseTransform(a, pose, W, H);
        g.translate(t.x, t.y);
        g.rotate(t.rotation * Math.PI / 180);
        g.scale(t.scaleX, t.scaleY);
        g.translate(-t.offsetX, -t.offsetY);
      }
      g.translate(a.box.x * W, a.box.y * H);
      g.rotate((a.box.rotation * Math.PI) / 180);
      paintDimHole(g, spotlightGeometry(a, W, H, view), phase);
    }
    context._context.drawImage(canvas, 0, 0, W, H);
  };
  return <Shape sceneFunc={draw} listening={false} />;
}

/** Small dark-glass label with a coloured accent line, centred on a point. */
function GlassChip({ x, y, text, color, opacity = 1, bold = false }: { x: number; y: number; text: string; color: string; opacity?: number; bold?: boolean }) {
  const width = Math.max(42, text.length * 7 + 16);
  return (
    <Group x={x} y={y} opacity={opacity} listening={false}>
      <Rect x={-width / 2} y={-10} width={width} height={20} cornerRadius={4} fill="rgba(8,12,18,0.88)" stroke={tint(color, 0.55)} strokeWidth={1} shadowColor="#000000" shadowBlur={6} shadowOpacity={0.5} shadowOffsetY={2} />
      <Rect x={-width / 2 + 4} y={-10} width={width - 8} height={1.6} fill={color} />
      <Text x={-width / 2} y={-9} width={width} height={20} text={text} fontSize={11} fontStyle={bold ? "bold" : "normal"} fill="#ffffff" align="center" verticalAlign="middle" />
    </Group>
  );
}

const isPale = (hex: string) => {
  const n = Number.parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 215;
};

/**
 * Broadcast player ring lying on the grass: soft contact shadow, a solid white
 * band, and a coloured segmented ring turning inside it. It drops in with a
 * small overshoot and sends out a fading ripple while it moves.
 */
function GroundRing({ f, style, glow, phase, moving, selected, exact = false }: { f: RingFrame; style: Annotation["style"]; glow: number; phase: number; moving: number | null; selected: boolean; exact?: boolean }) {
  const k = exact ? 1 : Math.max(0.05, easeBack(phase));
  const fade = exact ? 1 : Math.min(1, phase * 2.5);
  const b = bandLayout(style, f.rx);
  const sweep = exact ? TURN * Math.min(1, Math.max(0, phase)) : TURN;
  const band = [...f.arc(0, sweep, k, 56), ...reversed(f.arc(0, sweep, k * (1 - b.band), 56))];
  const accent = isPale(style.stroke) ? "#ffffff" : style.stroke;
  const centre = { x: f.cx, y: f.cy };
  const spin = ringLayout(style).turn + ringSpin(b.segments, b.gap, moving);
  const wave = moving == null ? null : ripple(moving);
  return (
    <>
      <Line points={f.arc(0, sweep, k * (1 - b.band / 2), 48)} closed={!exact || phase >= 1} stroke="rgba(0,0,0,0.5)" strokeWidth={Math.max(3, f.rx * b.band * 0.9)} y={Math.max(2, f.ry * 0.12)} opacity={0.55 * fade} shadowColor="#000000" shadowBlur={10} shadowOpacity={0.8} listening={false} />
      <Line
        points={f.arc(0, TURN, k * b.accentOuter, 48)}
        closed
        fillRadialGradientStartPoint={centre}
        fillRadialGradientEndPoint={centre}
        fillRadialGradientStartRadius={0}
        fillRadialGradientEndRadius={Math.max(f.rx * k, 1)}
        fillRadialGradientColorStops={[0, tint(accent, style.fillOpacity * 0.15 * fade), 1, tint(accent, style.fillOpacity * 0.9 * fade)]}
      />
      {wave && <Line points={[...f.arc(0, TURN, k * wave.scale * 1.06, 48), ...reversed(f.arc(0, TURN, k * wave.scale, 48))]} closed fill="#ffffff" opacity={wave.alpha * 0.8 * fade} listening={false} />}
      <Line points={band} closed fill="#ffffff" opacity={0.97 * fade} stroke="rgba(8,12,18,0.35)" strokeWidth={0.8} shadowColor={accent} shadowBlur={6 + 16 * glow} shadowOpacity={0.35 + 0.6 * glow} hitStrokeWidth={12} />
      {sweptSegments(ringSegments(b.segments, b.gap), spin, exact ? phase : Math.min(1, phase * 1.4)).map(([from, to], i) => (
        <Line key={i} points={[...f.arc(from, to, k * b.accentOuter, 14), ...reversed(f.arc(from, to, k * b.accentInner, 14))]} closed fill={accent} opacity={(isPale(style.stroke) ? 0.7 : 1) * fade} shadowColor={accent} shadowBlur={4 + 8 * glow} shadowOpacity={0.8} listening={false} />
      ))}
      {style.innerRing && <Line points={f.arc(0, sweep, k * 0.58, 48)} closed={!exact || phase >= 1} stroke={accent} strokeWidth={Math.max(1,style.strokeWidth * 0.35)} lineCap="round" listening={false} />}
      {selected && <Line points={f.arc(0, TURN, 1.18, 48)} closed stroke="#38bdf8" strokeWidth={1} dash={[4, 4]} strokeScaleEnabled={false} listening={false} />}
    </>
  );
}

/** Broadcast-style graphics: flight arcs with ground shadows, tapered arrows, 3D rings, tags and pitch text. */
export function BroadcastShape({ a, W, H, selected, phase = 1, time, view = null, part = "all", exact = false }: ShapeProps) {
  const s = a.style;
  const moving = loopPhase(a, time);
  const breathe = moving == null ? 1 : 0.83 + 0.17 * swell(moving);
  const glow = (s.glow ?? DEFAULT_GLOW) * breathe;
  const sw = s.strokeWidth;
  const head = s.headSize ?? sw * 5;
  const manual = cameraSquash(s.cameraTilt ?? 32);
  const anchor = "box" in a ? { x: a.box.x + a.box.width / 2, y: a.box.y + a.box.height * (a.kind === "spotlight" ? 0.88 : a.kind === "player_marker" ? 0.9 : 0.5) } : a.points[a.points.length - 1]!;
  // With a pitch reading the flattening comes from the real camera view at this spot.
  const read = view ? localSquash(view, anchor, W / Math.max(1, H)) : null;
  const squash = read ?? manual;
  /** Metres per screen pixel (sideways) at a picture point; null without a pitch reading. */
  const metresPerPixel = (at: Point) => {
    const across = view ? metresPerWidth(view, at) : null;
    return across ? across / Math.max(1, W) : null;
  };
  const grounded = (path: Point[], tail: number, front: number, headLength: number, headWidth: number) => {
    const m = metresPerPixel(path[Math.floor(path.length / 2)]!);
    const outline = view && m ? groundRibbon(view, path, tail * m, front * m, headLength * m, headWidth * m) : null;
    return outline ? outline.flatMap((p) => [p.x * W, p.y * H]) : null;
  };
  const middle = (p: Point, q: Point) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const shadow = { shadowColor: "#000000", shadowBlur: s.shadowBlur ?? sw * 2, shadowOpacity: s.shadowOpacity ?? 0.4, shadowOffsetX: s.shadowX ?? 0, shadowOffsetY: s.shadowY ?? 4 };
  const glowColor = selected ? "#38bdf8" : s.stroke;
  const px = (p: Point) => ({ x: p.x * W, y: p.y * H });

  if (a.kind === "lofted_arrow") {
    const start = px(a.points[0]!), apex = px(a.points[1] ?? a.points[0]!), end = px(a.points[a.points.length - 1]!);
    // The ball's flight draws itself from the kick to the landing.
    const reach = Math.max(0.001, exact ? phase : easeOut(phase));
    const flight = Array.from({ length: 33 }, (_, i) => arcAt(start, apex, end, (i / 32) * reach));
    const outline = ribbonOutline(flight, sw * 0.8, sw * 2.1, head, head * 0.92);
    const landed = { x: start.x + (end.x - start.x) * reach, y: start.y + (end.y - start.y) * reach };
    return (
      <>
        {/* Where the ball travels over the ground, and where it lands. */}
        <Line points={[start.x + (s.shadowX ?? 0), start.y + (s.shadowY ?? 4), landed.x + (s.shadowX ?? 0), landed.y + (s.shadowY ?? 4)]} stroke="#000000" opacity={s.shadowOpacity ?? 0.34} strokeWidth={sw * 0.7} lineCap="round" dash={[sw * 2, sw * 2.2]} {...shadow} listening={false} />
        {phase >= 1 && <Ellipse x={end.x} y={end.y} radiusX={sw * 3.4} radiusY={sw * 2.7 * squash} fill={tint("#000000", s.shadowOpacity ?? 0.36)} listening={false} />}
        {phase >= 1 && <Ellipse x={end.x} y={end.y} radiusX={sw * 3.4} radiusY={sw * 2.7 * squash} stroke={tint(s.stroke, 0.9)} strokeWidth={Math.max(1.5, sw * 0.4)} listening={false} />}
        <Line
          points={outline}
          closed
          fillLinearGradientStartPoint={start}
          fillLinearGradientEndPoint={end}
          fillLinearGradientColorStops={[0, tint(s.stroke, 0.35), 0.55, tint(s.stroke, 0.9), 1, s.stroke]}
          stroke="rgba(8,12,18,0.4)"
          strokeWidth={1}
          shadowColor={glowColor}
          shadowBlur={sw * (1+glow*3)}
          shadowOpacity={glow}
          hitStrokeWidth={14}
        />
        {moving != null && phase >= 1 && (() => { const p = arcAt(start,apex,end,moving); const g = {x:start.x+(end.x-start.x)*moving,y:start.y+(end.y-start.y)*moving}; return <>
          <Ellipse x={g.x+(s.shadowX??0)} y={g.y+(s.shadowY??4)} radiusX={sw*1.7} radiusY={sw*0.7*squash} fill="#000" opacity={(s.shadowOpacity??0.34)*Math.sin(Math.PI*moving)} {...shadow} listening={false} />
          <Ellipse x={p.x} y={p.y} radiusX={sw*0.9} radiusY={sw*0.9} fill="#fff" opacity={Math.sin(Math.PI*moving)} shadowColor={s.stroke} shadowBlur={sw*4} shadowOpacity={glow} listening={false} />
        </>; })()}
      </>
    );
  }

  if (a.kind === "ribbon_arrow") {
    // A pass along the ground: a tapered band that draws itself from the passer to the receiver, with light running along it.
    const first = a.points[0]!, far = a.points[a.points.length - 1]!;
    const reach = Math.max(0.001, exact ? phase : easeOut(phase));
    const last = { x: first.x + (far.x - first.x) * reach, y: first.y + (far.y - first.y) * reach };
    const start = px(first), end = px(last);
    const outline = grounded([first, middle(first, last), last], sw * 0.7, sw * 2.4, head, head * 0.96)
      ?? ribbonOutline([start, { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, end], sw * 0.7, sw * 2.4, head, head * 0.96);
    const fade = Math.min(1, phase * 3);
    return (<>
      <Line points={outline} closed fill="#000" opacity={(s.shadowOpacity ?? 0.4) * fade} x={s.shadowX ?? 0} y={s.shadowY ?? 5} shadowColor="#000" shadowBlur={s.shadowBlur ?? 10} shadowOpacity={s.shadowOpacity ?? 0.4} listening={false} />
      <Line
        points={outline}
        closed
        opacity={fade}
        fillLinearGradientStartPoint={start}
        fillLinearGradientEndPoint={end}
        fillLinearGradientColorStops={[0, tint(s.stroke, 0.35), 0.4, tint(s.stroke, 0.88), 1, s.stroke]}
        stroke="rgba(8,12,18,0.4)"
        strokeWidth={1}
        lineJoin="round"
        shadowColor={glowColor}
        shadowBlur={sw * (1 + 2 * glow)}
        shadowOpacity={0.3 + 0.5 * glow}
        hitStrokeWidth={14}
      />
      {moving != null && phase >= 1 && [0, 1, 2, 3, 4].map((i) => {
        const at = moving - i * 0.035;
        if (at <= 0) return null;
        const size = Math.max(1.5, sw * (0.8 - i * 0.12));
        return <Ellipse key={i} x={start.x + (end.x - start.x) * at} y={start.y + (end.y - start.y) * at} radiusX={size} radiusY={size * Math.max(0.5, squash)} fill="#ffffff" opacity={(1 - i / 5) * Math.sin(Math.PI * moving)} shadowColor={s.stroke} shadowBlur={sw * 3} shadowOpacity={glow} listening={false} />;
      })}
    </>);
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
          // Chevrons arrive one after another along the run.
          const arrived = Math.min(1, Math.max(0, easeOut(phase) * (count + 1) - i));
          if (arrived <= 0) return null;
          return (
            <Line
              key={i}
              points={chevron(last ? length : ((i + 1) / count) * length, last ? 1.5 : 1)}
              stroke={s.stroke}
              strokeWidth={last ? sw * 1.5 : sw}
              opacity={arrived * (moving == null || last ? 0.3 + 0.7 * ((i + 1) / count) : 0.2+0.8*flow((i+1)/count,moving))}
              lineCap="round"
              lineJoin="round"
              shadowColor={selected ? "#38bdf8" : "#000000"}
              shadowBlur={sw * 1.5}
              shadowOpacity={0.55}
              shadowOffsetY={2}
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
    const first = a.points[0]!, last = a.points[a.points.length - 1]!;
    const top = grounded([first, middle(first, last), last], sw * 2.6, sw * 2.6, head, head * 0.95) ?? groundArrowOutline(start, end, sw * 2.6, head, head * 0.95, squash);
    const thickness = Math.max(2, Math.round(sw * (0.5 + 1.6 * (s.depth ?? 0.5))));
    return (
      <>
        <Line points={lower(top, thickness + sw * 0.9)} closed fill={tint("#000000", s.shadowOpacity ?? 0.4)} {...shadow} listening={false} />
        {Array.from({ length: thickness }, (_, i) => (
          <Line key={i} points={lower(top, thickness - i)} closed fill={shade(s.stroke, 0.42 + 0.12 * (i / thickness))} listening={false} />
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
        <Line points={flat} closed fill={tint(s.stroke, s.fillOpacity * breathe)} stroke={s.stroke} strokeWidth={Math.max(1.5, sw * 0.6)} lineJoin="round" hitStrokeWidth={14} shadowColor={glowColor} shadowBlur={sw * 2} shadowOpacity={0.7} />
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
    const all = points.flatMap((p) => [p.x, p.y]);
    const path = partialPath(points, phase).flatMap((p) => [p.x, p.y]);
    const ring = Math.max(12, sw * 3.5);
    const ys = points.map((p) => p.y);
    return <>
      {points.length >= 3 && s.formationFill !== false && <Line points={all} closed fillLinearGradientStartPoint={{ x: 0, y: Math.min(...ys) }} fillLinearGradientEndPoint={{ x: 0, y: Math.max(...ys) }} fillLinearGradientColorStops={[0, tint(s.stroke, s.fillOpacity * 0.35 * phase), 1, tint(s.stroke, s.fillOpacity * phase)]} listening={false} />}
      <Line points={all} stroke="rgba(0,0,0,0.001)" strokeWidth={sw} hitStrokeWidth={16} />
      <Line points={path} stroke="#05090d" strokeWidth={sw + 3} opacity={0.5} lineCap="round" lineJoin="round" listening={false} />
      <NeonLine points={path} color={s.stroke} width={sw} glow={glow} core={0.28} />
      {moving != null && points.slice(1).map((p,i) => { const q=points[i]!; return <Ellipse key={`travel-${i}`} x={q.x+(p.x-q.x)*moving} y={q.y+(p.y-q.y)*moving} radiusX={2.4} radiusY={2.4} fill="#fff" opacity={Math.sin(Math.PI*moving)*phase} shadowColor={s.stroke} shadowBlur={8} shadowOpacity={glow} listening={false} />; })}
      {points.map((p, i) => {
        // On a read pitch every marker is the same size in metres, so far players get smaller rings.
        const circle = view ? groundCircle(view, a.points[i]!, 1.1, 32) : null;
        const flat = circle?.flatMap((c) => [c.x * W, c.y * H]) ?? ellipseArc(p.x, p.y, ring, ring * squash, 0, TURN * (31 / 32), 31);
        const lift = p.y - Math.min(...flat.filter((_, n) => n % 2 === 1));
        const label = a.playerLabels?.[i];
        return <Group key={i} opacity={Math.min(1, Math.max(0, phase * points.length - i))} listening={false}>
          <Line points={flat} closed fill={tint(s.stroke, 0.2)} />
          <NeonLine points={flat} closed color={s.stroke} width={Math.max(2, sw * 0.6)} glow={glow} />
          {moving != null && <NeonLine points={flat.map((v,n) => (n%2 ? p.y : p.x)+(v-(n%2 ? p.y : p.x))*ripple(moving).scale)} closed color={s.stroke} width={1.3} glow={glow*0.3} opacity={ripple(moving).alpha} core={0} />}
          <Ellipse x={p.x} y={p.y} radiusX={3} radiusY={Math.max(1.5, 3 * squash)} fill="#ffffff" shadowColor={s.stroke} shadowBlur={8} shadowOpacity={1} />
          {label && <GlassChip x={p.x} y={p.y - lift - 18} text={label} color={s.stroke} bold />}
        </Group>; })}
      {points.slice(1).map((p, i) => {
        // A typed label wins; otherwise the distance measured on the read pitch.
        const measured = view && s.showDistances !== false ? measuredBetween(view, a.points[i]!, a.points[i + 1]!) : null;
        const label = a.edgeLabels?.[i] || (measured != null ? formatMetres(measured) : "");
        if (!label) return null;
        const q = points[i]!;
        return <GlassChip key={`edge-${i}`} x={(p.x + q.x) / 2} y={(p.y + q.y) / 2} text={label} color={s.stroke} opacity={phase} />;
      })}
    </>;
  }

  if (!("box" in a)) return null;
  const w = a.box.width * W;
  const h = a.box.height * H;

  if (a.kind === "ring" || a.kind === "neon_ring" || a.kind === "disc_ring") {
    const lean = manual / 0.5;
    const f = ringFrame(a.box, { x: w / 2, y: h / 2 }, w / 2, (h / 2) * lean, W, H, view);
    const full = f.arc(0, TURN, 1, 48);
    const centre = { x: f.cx, y: f.cy };
    const gradient = { fillRadialGradientStartPoint: centre, fillRadialGradientEndPoint: centre, fillRadialGradientStartRadius: 0, fillRadialGradientEndRadius: Math.max(f.rx, 1) };

    if (a.kind === "ring") return <GroundRing f={f} style={s} glow={glow} phase={phase} moving={moving} selected={selected} exact={exact} />;

    if (a.kind === "neon_ring") {
      // Segments of light around a player: soft halo, saturated tube, white-hot centre; thicker on the side nearest the camera.
      const band = Math.max(2.5, sw * 1.1);
      const layout = ringLayout(s);
      const whole = layout.gap === 0 && layout.segments === 1 && phase >= 1;
      return (
        <>
          <Line
            points={full}
            closed
            {...gradient}
            fillRadialGradientColorStops={[0, tint(s.stroke, 0.02), 0.6, tint(s.stroke, s.fillOpacity * 0.35 * phase), 1, tint(s.stroke, s.fillOpacity * 0.85 * phase)]}
          />
          {sweptSegments(ringSegments(layout.segments, layout.gap), layout.turn + ringSpin(layout.segments, layout.gap, moving), phase).map(([from, to], i) => (
            <NeonLine key={i} points={f.arc(from, to, 1, 18)} color={s.stroke} width={band * (0.7 + 0.6 * f.near((from + to) / 2))} glow={glow} closed={whole} />
          ))}
          {moving != null && <NeonLine points={f.arc(0, TURN, ripple(moving).scale, 48)} closed color={s.stroke} width={Math.max(1,band*0.28)} glow={glow*0.35} opacity={ripple(moving).alpha * phase} core={0} />}
          {layout.inner && <NeonLine points={f.arc(0, TURN * phase, 0.72, 48)} color={s.stroke} width={Math.max(1, band * 0.35)} glow={glow * 0.5} core={0} />}
          {selected && <Line points={f.arc(0, TURN, 1.16, 48)} closed stroke="#38bdf8" strokeWidth={1} dash={[4, 4]} strokeScaleEnabled={false} listening={false} />}
        </>
      );
    }

    // disc_ring: a raised ring with real thickness: shadow on the grass, dark outer wall, lit top.
    const band = Math.max(3, sw * 1.5);
    const thickness = Math.max(3, f.ry * (0.12 + 0.5 * (s.depth ?? 0.5)));
    const front = f.arc(f.nearAngle - Math.PI / 2, f.nearAngle + Math.PI / 2, 1, 28);
    return (
      <>
        <Line points={lower(f.arc(0, TURN, 1.04, 48), thickness * 1.25)} closed fill="rgba(0,0,0,0.38)" shadowColor="#000000" shadowBlur={band * 2.5} shadowOpacity={0.7} listening={false} />
        <Line
          points={[...front, ...lower(reversed(front), thickness)]}
          closed
          fillLinearGradientStartPoint={{ x: f.cx - f.rx, y: 0 }}
          fillLinearGradientEndPoint={{ x: f.cx + f.rx, y: 0 }}
          fillLinearGradientColorStops={[0, shade(s.stroke, 0.32), 0.45, shade(s.stroke, 0.62), 1, shade(s.stroke, 0.28)]}
          listening={false}
        />
        <Line
          points={full}
          closed
          {...gradient}
          fillRadialGradientColorStops={[0, tint(s.stroke, s.fillOpacity * 0.3), 0.72, tint(s.stroke, s.fillOpacity), 0.74, s.stroke, 1, shade(s.stroke, 1.25)]}
          stroke={selected ? "#38bdf8" : shade(s.stroke, 1.5)}
          strokeWidth={1.4}
          lineJoin="round"
          strokeScaleEnabled={false}
        />
        <Line points={f.arc(0, TURN, 0.73, 48)} closed stroke={shade(s.stroke, 0.45)} strokeWidth={Math.max(1, band * 0.3)} strokeScaleEnabled={false} listening={false} />
        <Line points={lower(f.arc(f.nearAngle - Math.PI * 0.3, f.nearAngle + Math.PI * 0.3, 1, 16), thickness)} stroke={tint("#ffffff", 0.35)} strokeWidth={1} listening={false} />
      </>
    );
  }

  if (a.kind === "spotlight") {
    // A column of light standing around the player on a bright pool; the rest of the picture can be darkened by StageDim.
    const full = spotlightGeometry(a, W, H, view);
    const grow = easeOut(phase);
    // The pool opens first, then the column rises out of it.
    const shape = { ...full, rx: full.rx * (0.35 + 0.65 * grow), ry: full.ry * (0.35 + 0.65 * grow) };
    const strength = Math.max(0.3, Math.min(1, s.fillOpacity * 2.4)) * Math.min(1, phase * 1.6) * breathe;
    return (
      <>
        <Line points={[full.cx - full.rx, 0, full.cx + full.rx, 0, full.cx + full.rx, full.cy, full.cx, full.cy + full.ry, full.cx - full.rx, full.cy]} closed fill="rgba(0,0,0,0.001)" />
        <SpotlightLight shape={shape} color={s.stroke} strength={strength} glow={glow} phase={moving} />
        {selected && <Line points={ellipseArc(full.cx, full.cy, full.rx, full.ry, 0, TURN, 40)} closed stroke="#38bdf8" strokeWidth={1} dash={[4, 4]} listening={false} />}
      </>
    );
  }

  if (a.kind === "player_marker") {
    // One object for a player: neon ring at the feet, a thin stem of light, and a glass name card above the head.
    const m = markerLayout(w, h, squash);
    const f = ringFrame(a.box, m.feet, m.ringRx, m.ringRy, W, H, view);
    const unit = (value: number) => Math.min(1, Math.max(0, value));
    const sweep = unit(phase * 1.6), rise = unit((phase - 0.25) / 0.5), show = unit((phase - 0.55) / 0.45);
    const base = part !== "upper", upper = part !== "base";
    const { number, name } = splitPlayerTag(a.text ?? "");
    const card = m.cardHeight;
    const chip = number ? card * 1.25 : 0;
    const stemEnd = f.cy - (f.cy - m.stemTop) * rise;
    return (
      <>
        {base && (
          <>
            <GroundRing f={f} style={s} glow={glow} phase={sweep} moving={moving} selected={false} />
            {/* The stem rises behind the player, so the player's body hides it when isolation is on. */}
            {rise > 0 && <NeonLine points={[f.cx, f.cy, f.cx, stemEnd]} color={s.stroke} width={Math.max(1.5, sw * 0.45)} glow={glow * 0.8} />}
            {/* Invisible handles so the stem and the card can be grabbed too. */}
            <Line points={[f.cx, f.cy, f.cx, m.stemTop]} stroke="rgba(0,0,0,0.001)" strokeWidth={2} hitStrokeWidth={14} />
            <Rect width={w} height={card} fill="rgba(0,0,0,0.001)" />
          </>
        )}
        {upper && (
          <>
            <Group opacity={show} y={(1 - show) * 8} listening={false}>
              <Rect width={w} height={card} cornerRadius={4} fill="rgba(8,12,18,0.88)" stroke={selected ? "#38bdf8" : tint(s.stroke, 0.55)} strokeWidth={1} shadowColor="#000000" shadowBlur={10} shadowOpacity={0.55} shadowOffsetY={3} />
              {number && <Rect width={chip} height={card} cornerRadius={[4, 0, 0, 4]} fill={s.stroke} />}
              {number && <Text width={chip} height={card} text={number} fontSize={Math.max(9, card * 0.6)} fontStyle="bold" fill="#0a0f14" align="center" verticalAlign="middle" />}
              <Text x={chip} width={Math.max(1, w - chip)} height={card} padding={Math.max(3, card * 0.18)} text={name.toUpperCase()} fontSize={Math.max(9, card * 0.46)} fontStyle="bold" letterSpacing={0.8} fill="#ffffff" align="center" verticalAlign="middle" wrap="none" ellipsis />
              <NeonLine points={[chip + 4, card, w - 4, card]} color={s.stroke} width={1.6} glow={glow} />
              <Ellipse x={f.cx} y={m.stemTop} radiusX={2.6} radiusY={2.6} fill="#ffffff" shadowColor={s.stroke} shadowBlur={8} shadowOpacity={1} />
            </Group>
          </>
        )}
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
        {view ? <CalibratedText a={a} view={view} W={W} H={H} /> : <PitchText text={(a.text ?? "").toUpperCase()} width={w} height={h} color={s.stroke} depth={s.depth ?? 0} />}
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
  const thickness = Math.max(0, Math.round(height * 0.035 * depth));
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
    if (thickness > 0) lay(plates.side, thickness * 2.2);
    native.restore();
    for (let i = thickness; i >= 1; i -= 1) lay(plates.side, i);
    lay(plates.face, 0);
  };
  return <Shape sceneFunc={draw} listening={false} />;
}

/** Texture tessellated on the pitch plane; the camera matrix, not a visual squash, places every vertex. */
function CalibratedText({ a, view, W, H }: { a: BoxAnnotation; view: PitchView; W: number; H: number }) {
  const w = a.box.width * W, h = a.box.height * H;
  const plate = useMemo(() => letterPlate((a.text ?? "").toUpperCase(), w, h, a.style.stroke), [a.text, w, h, a.style.stroke]);
  const draw = (context: Konva.Context) => {
    const start = toPitch(view, { x: a.box.x, y: a.box.y });
    const finish = toPitch(view, { x: a.box.x + a.box.width, y: a.box.y + a.box.height });
    if (!start || !finish) return;
    const angle = -a.box.rotation * Math.PI / 180;
    const vertex = (u: number, v: number) => {
      const dx = (finish.x - start.x) * u, dy = (finish.y - start.y) * v;
      const image = toImage(view, { x: start.x + dx, y: start.y + dy });
      if (!image) return null;
      const x = (image.x - a.box.x) * W, y = (image.y - a.box.y) * H;
      return { x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) };
    };
    const ctx = context._context;
    const triangle = (uv: readonly Point[]) => {
      const points = uv.map(p => vertex(p.x, p.y));
      if (points.some(p => !p)) return;
      const p = points as Point[], src = uv.map(p => ({ x: p.x * plate.width, y: p.y * plate.height }));
      const x1 = src[1]!.x - src[0]!.x, x2 = src[2]!.x - src[0]!.x, y1 = src[1]!.y - src[0]!.y, y2 = src[2]!.y - src[0]!.y;
      const det = x1 * y2 - x2 * y1;
      if (Math.abs(det) < 1e-8) return;
      const dx1 = p[1]!.x - p[0]!.x, dx2 = p[2]!.x - p[0]!.x, dy1 = p[1]!.y - p[0]!.y, dy2 = p[2]!.y - p[0]!.y;
      const A = (dx1 * y2 - dx2 * y1) / det, C = (dx2 * x1 - dx1 * x2) / det;
      const B = (dy1 * y2 - dy2 * y1) / det, D = (dy2 * x1 - dy1 * x2) / det;
      ctx.save(); ctx.beginPath(); ctx.moveTo(p[0]!.x, p[0]!.y); ctx.lineTo(p[1]!.x, p[1]!.y); ctx.lineTo(p[2]!.x, p[2]!.y); ctx.closePath(); ctx.clip();
      ctx.transform(A, B, C, D, p[0]!.x - A * src[0]!.x - C * src[0]!.y, p[0]!.y - B * src[0]!.x - D * src[0]!.y);
      ctx.drawImage(plate, 0, 0); ctx.restore();
    };
    for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) {
      const p = { x: x / 20, y: y / 10 }, q = { x: (x + 1) / 20, y: y / 10 }, r = { x: (x + 1) / 20, y: (y + 1) / 10 }, t = { x: x / 20, y: (y + 1) / 10 };
      triangle([p, q, r]); triangle([p, r, t]);
    }
  };
  return <Shape sceneFunc={draw} listening={false} />;
}
