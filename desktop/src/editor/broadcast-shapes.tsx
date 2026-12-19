import { Ellipse, Group, Line, Path, Rect, Text } from "react-konva";
import type { Annotation, Point } from "../core/contracts/telestration-engine";
import { arcAt, ribbonOutline, splitPlayerTag } from "./geometry";

const BROADCAST = new Set(["lofted_arrow", "ribbon_arrow", "chevron_arrow", "ring", "player_tag", "pitch_text"]);
export const isBroadcastKind = (kind: string) => BROADCAST.has(kind);

function tint(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const n = Number.parseInt(full.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.min(1, Math.max(0, alpha))})`;
}

interface ShapeProps {
  a: Annotation;
  W: number;
  H: number;
  selected: boolean;
}

/** Broadcast-style graphics: flight arcs with ground shadows, tapered arrows, 3D rings, tags and pitch text. */
export function BroadcastShape({ a, W, H, selected }: ShapeProps) {
  const s = a.style;
  const sw = s.strokeWidth;
  const glowColor = selected ? "#38bdf8" : s.stroke;
  const px = (p: Point) => ({ x: p.x * W, y: p.y * H });

  if (a.kind === "lofted_arrow") {
    const start = px(a.points[0]!), apex = px(a.points[1] ?? a.points[0]!), end = px(a.points[a.points.length - 1]!);
    const flight = Array.from({ length: 33 }, (_, i) => arcAt(start, apex, end, i / 32));
    const outline = ribbonOutline(flight, sw * 0.7, sw * 1.9, sw * 5, sw * 4.6);
    return (
      <>
        {/* Where the ball travels over the ground, and where it lands. */}
        <Line points={[start.x, start.y, end.x, end.y]} stroke="#000000" opacity={0.34} strokeWidth={sw * 1.2} lineCap="round" shadowColor="#000000" shadowBlur={sw * 1.6} shadowOpacity={0.6} listening={false} />
        <Ellipse x={end.x} y={end.y} radiusX={sw * 3.4} radiusY={sw * 1.35} fill="rgba(0,0,0,0.36)" listening={false} />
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
    const outline = ribbonOutline([start, { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, end], sw * 0.4, sw * 2.2, sw * 5.2, sw * 5);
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

  if (!("box" in a)) return null;
  const w = a.box.width * W;
  const h = a.box.height * H;

  if (a.kind === "ring") {
    const rx = w / 2, ry = h / 2;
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
    // Lean the letters back and stack dark copies underneath so the word lies on the grass with thickness.
    const lean = -0.9 * (s.depth ?? 0.6);
    const size = Math.max(10, h * 0.92);
    const thickness = Math.max(2, Math.round(size * 0.07));
    const common = { width: w, height: h, text: (a.text ?? "").toUpperCase(), fontSize: size, fontStyle: "bold", letterSpacing: size * 0.06, align: "center" as const, verticalAlign: "middle" as const, wrap: "none" as const };
    return (
      <>
        <Rect width={w} height={h} fill="rgba(0,0,0,0.001)" stroke={selected ? "#38bdf8" : undefined} strokeWidth={1} dash={[3, 3]} strokeScaleEnabled={false} />
        <Group skewX={lean} x={-lean * h * 0.5} listening={false}>
          {Array.from({ length: thickness }, (_, i) => (
            <Text key={i} {...common} y={thickness - i} fill="rgba(6,10,14,0.85)" />
          ))}
          <Text {...common} fill={s.stroke} shadowColor="#000000" shadowBlur={6} shadowOpacity={0.45} />
        </Group>
      </>
    );
  }
  return null;
}
