// Presentation-only SVG tactics board: grass, markings, kits/tokens,
// equipment, curved arrows, ball trail. All geometry from model.ts.
import { forwardRef } from "react";
import {
  bezier,
  contrastInk,
  textEntrance,
  textStyleOf,
  rosterCardHeight,
  sortRosterRows,
  controlPoint,
  equipColor,
  overloadHull,
  rectDims,
  lightRadius,
  manPairs,
  smoothPath,
  sprintLevel,
  PITCH_H,
  PITCH_W,
  type BoardArrow,
  type BoardItem,
  type FormationMarkingStyle,
  type ZoneFill,
  type ZoneShape,
  type LabelMode,
  type PitchMode,
  type PlayerStyle,
  type Pt,
  wavyPoints,
} from "@/lib/tactics-board/model";

const teamFill = (t?: string) => (t === "away" ? "var(--board-away)" : t === "gk" ? "var(--board-gk)" : "var(--board-home)");
const teamNum = (t?: string) => `var(--board-${t === "away" ? "away" : t === "gk" ? "gk" : "home"}-num)`;
const teamHi = (t?: string) => (t === "away" ? "var(--board-away-hi)" : t === "gk" ? "var(--board-ink)" : "var(--board-home-hi)");

export function Grass({ mode }: { mode: PitchMode }) {
  if (mode === "drill") {
    const rings = Array.from({ length: 16 }, (_, i) => 80 - i * 5);
    return (
      <g>
        <rect x={-30} y={-30} width={PITCH_W + 60} height={PITCH_H + 60} fill="var(--board-grass-a)" />
        {rings.map((r, i) => (
          <circle key={r} cx={PITCH_W / 2} cy={PITCH_H / 2} r={r} fill={i % 2 ? "var(--board-grass-a)" : "var(--board-grass-b)"} />
        ))}
      </g>
    );
  }
  const bands = 14;
  const half = mode === "half";
  return (
    <g>
      <rect x={-30} y={-30} width={PITCH_W + 60} height={PITCH_H + 60} fill="var(--board-night-b)" opacity={half ? 0.55 : 1} />
      {half && (
        <defs>
          <clipPath id="half-pitch-clip"><rect x={PITCH_W / 2 - 0.2} y={-3} width={PITCH_W / 2 + 6} height={PITCH_H + 6} /></clipPath>
        </defs>
      )}
      <g clipPath={half ? "url(#half-pitch-clip)" : undefined}>
      <defs>
        <linearGradient id="turf-stripe-a" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--board-night-a)" />
          <stop offset="50%" stopColor="var(--board-night-a)" stopOpacity={0.92} />
          <stop offset="100%" stopColor="var(--board-night-a)" />
        </linearGradient>
        <linearGradient id="turf-sheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.05} />
          <stop offset="50%" stopColor="#ffffff" stopOpacity={0} />
          <stop offset="100%" stopColor="#000000" stopOpacity={0.08} />
        </linearGradient>
        <radialGradient id="flood-vignette" cx="50%" cy="50%" r="72%">
          <stop offset="70%" stopColor="#000000" stopOpacity={0} />
          <stop offset="100%" stopColor="#000000" stopOpacity={0.22} />
        </radialGradient>
      </defs>
      <rect x={-4} y={-4} width={PITCH_W + 8} height={PITCH_H + 8} fill="var(--board-night-b)" />
      {Array.from({ length: bands }, (_, i) => (
        <rect key={i} x={(PITCH_W / bands) * i} y={0} width={PITCH_W / bands + 0.05} height={PITCH_H} fill={i % 2 ? "url(#turf-stripe-a)" : "var(--board-night-b)"} />
      ))}
      <rect x={0} y={0} width={PITCH_W} height={PITCH_H} fill="url(#turf-sheen)" pointerEvents="none" />
      <g fill="none" stroke="var(--board-line)" strokeWidth={0.3} opacity={0.75}>
        <rect x={0} y={0} width={PITCH_W} height={PITCH_H} />
        <line x1={PITCH_W / 2} y1={0} x2={PITCH_W / 2} y2={PITCH_H} />
        <circle cx={PITCH_W / 2} cy={PITCH_H / 2} r={9.15} />
        <rect x={0} y={13.84} width={16.5} height={40.32} />
        <rect x={PITCH_W - 16.5} y={13.84} width={16.5} height={40.32} />
        <rect x={0} y={24.84} width={5.5} height={18.32} />
        <rect x={PITCH_W - 5.5} y={24.84} width={5.5} height={18.32} />
        <path d={`M16.5 26.7 A9.15 9.15 0 0 1 16.5 41.3`} />
        <path d={`M${PITCH_W - 16.5} 26.7 A9.15 9.15 0 0 0 ${PITCH_W - 16.5} 41.3`} />
        {/* corner arcs (1 m) */}
        <path d={`M1 0 A1 1 0 0 1 0 1 M${PITCH_W - 1} 0 A1 1 0 0 0 ${PITCH_W} 1 M0 ${PITCH_H - 1} A1 1 0 0 1 1 ${PITCH_H} M${PITCH_W} ${PITCH_H - 1} A1 1 0 0 0 ${PITCH_W - 1} ${PITCH_H}`} />
        {/* tactical channels (half-spaces) */}
        <g strokeDasharray="1 1.2" opacity={0.35}>
          {[13.84, 24.84, 43.16, 54.16].map((y) => <line key={y} x1={0} y1={y} x2={PITCH_W} y2={y} />)}
        </g>
      </g>
      <circle cx={PITCH_W / 2} cy={PITCH_H / 2} r={0.35} fill="var(--board-line)" />
      {[11, PITCH_W - 11].map((x) => <circle key={x} cx={x} cy={PITCH_H / 2} r={0.3} fill="var(--board-line)" />)}
      <rect x={-30} y={-30} width={PITCH_W + 60} height={PITCH_H + 60} fill="url(#flood-vignette)" pointerEvents="none" />
      </g>
      {!half && <PitchGoal side="left" />}
      <PitchGoal side="right" />
      {half && (
        <rect x={PITCH_W / 2} y={0} width={PITCH_W / 2} height={PITCH_H} fill="none" stroke="var(--board-line)" strokeWidth={0.3} opacity={0.75} />
      )}
    </g>
  );
}

const easeOut = (r: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, r)), 3);

const chip = { fill: "var(--board-shadow)", opacity: 0.88 };

/** Dimension ruler drawn just outside an edge: ticks at both ends, centred metre label. */
function Ruler({ a, b, side, text, rotated, opacity = 1 }: { a: Pt; b: Pt; side: Pt; text: string; rotated?: boolean; opacity?: number }) {
  const p1 = { x: a.x + side.x, y: a.y + side.y }, p2 = { x: b.x + side.x, y: b.y + side.y };
  const n = Math.hypot(side.x, side.y) || 1;
  const t = { x: (side.x / n) * 0.6, y: (side.y / n) * 0.6 };
  const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
  return (
    <g opacity={opacity} pointerEvents="none">
      <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="var(--board-ink)" strokeWidth={0.18} />
      {[p1, p2].map((p, i) => <line key={i} x1={p.x - t.x} y1={p.y - t.y} x2={p.x + t.x} y2={p.y + t.y} stroke="var(--board-ink)" strokeWidth={0.22} />)}
      <g transform={`translate(${mx} ${my})${rotated ? " rotate(90)" : ""}`}>
        <rect x={-text.length * 0.42 - 0.6} y={-1.05} width={text.length * 0.84 + 1.2} height={2.1} rx={1.05} {...chip} />
        <text textAnchor="middle" dominantBaseline="central" fontSize={1.3} fontWeight={800} fill="var(--board-ink)">{text}</text>
      </g>
    </g>
  );
}

/** Shaded-zone body: rectangle or ellipse with hatched / solid / outline / glow treatment. */
function ZoneBody({ id, x, y, w, h, col, shape, fill, selected }: { id: string; x: number; y: number; w: number; h: number; col: string; shape: ZoneShape; fill: ZoneFill; selected?: boolean }) {
  const geo = (p: React.SVGAttributes<SVGElement>) =>
    shape === "ellipse" ? <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...p} /> : <rect x={x} y={y} width={w} height={h} rx={0.6} {...p} />;
  const sw = selected ? 0.45 : 0.3;
  const pid = `zf-${id}`;
  return (
    <>
      {fill === "hatch" && (
        <defs>
          <pattern id={pid} width={1.4} height={1.4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={1.4} stroke={col} strokeWidth={0.35} opacity={0.7} />
          </pattern>
        </defs>
      )}
      {fill === "glow" && (
        <defs>
          <radialGradient id={pid} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={col} stopOpacity={0.55} />
            <stop offset="70%" stopColor={col} stopOpacity={0.18} />
            <stop offset="100%" stopColor={col} stopOpacity={0} />
          </radialGradient>
        </defs>
      )}
      {fill !== "glow" && geo({ fill: "none", stroke: col, strokeOpacity: 0.22, strokeWidth: 1.3, pointerEvents: "none" })}
      {fill === "hatch" && (
        <>
          {geo({ fill: `url(#${pid})`, stroke: col, strokeWidth: sw, strokeDasharray: "1 0.6" })}
          {geo({ fill: col, opacity: 0.12, pointerEvents: "none" })}
        </>
      )}
      {fill === "solid" && geo({ fill: col, fillOpacity: 0.3, stroke: col, strokeWidth: sw + 0.05 })}
      {fill === "outline" && geo({ fill: "transparent", stroke: col, strokeWidth: sw + 0.15, strokeDasharray: "1.4 0.8", strokeLinecap: "round" })}
      {fill === "glow" && geo({ fill: `url(#${pid})`, stroke: selected ? col : "none", strokeWidth: 0.25, strokeOpacity: 0.6 })}
    </>
  );
}

const fmtM = (v: number) => `${v.toFixed(v < 10 ? 1 : 0)} m`;

export function ArrowShape(props: { a: BoardArrow; dims?: boolean; selected?: boolean; onPointerDown?: (e: React.PointerEvent) => void; rotated?: boolean; reveal?: number; clock?: number }) {
  const { a, selected, onPointerDown, rotated } = props;
  const r = props.reveal ?? 1;
  const e = easeOut(r);
  const cursor = { cursor: onPointerDown ? "pointer" : undefined };
  if (a.kind === "light") {
    const rr = lightRadius(a);
    return (
      <g onPointerDown={onPointerDown} style={cursor}>
        <circle cx={a.from.x} cy={a.from.y} r={rr * 0.7} fill="transparent" />
        {selected && <circle cx={a.from.x} cy={a.from.y} r={rr * 0.7} fill="none" stroke="var(--board-ink)" strokeOpacity={0.5} strokeWidth={0.2} strokeDasharray="0.8 0.6" pointerEvents="none" />}
      </g>
    );
  }
  if (a.kind === "zone" || a.kind === "area") {
    const x = Math.min(a.from.x, a.to.x), y = Math.min(a.from.y, a.to.y);
    const { w, h, area } = rectDims(a.from, a.to);
    const cx = x + w / 2, cy = y + h / 2;
    const s = 0.9 + 0.1 * e;
    const isArea = a.kind === "area";
    const col = a.color ?? (isArea ? "var(--board-line)" : "var(--board-spot)");
    const dims = !!props.dims;
    return (
      <g onPointerDown={onPointerDown} style={cursor}>
        <g opacity={e} transform={`translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})`}>
          {isArea ? (
            <>
              <rect x={x} y={y} width={w} height={h} rx={0.3} fill="none" stroke={col} strokeOpacity={0.22} strokeWidth={1.3} pointerEvents="none" />
              <rect x={x} y={y} width={w} height={h} rx={0.3} fill={col} fillOpacity={0.12} stroke={col} strokeWidth={selected ? 0.4 : 0.28} />
            </>
          ) : (
            <ZoneBody id={a.id} x={x} y={y} w={w} h={h} col={col} shape={a.shape ?? "rect"} fill={a.fill ?? "hatch"} selected={selected} />
          )}
          {isArea && [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([px, py], i) => <circle key={i} cx={px} cy={py} r={0.35} fill={col} />)}
          {a.label && (
            <text x={cx} y={cy} transform={rotated ? `rotate(90 ${cx} ${cy})` : undefined} textAnchor="middle" dominantBaseline="middle" fontSize={1.9} fontWeight={800} fill="var(--board-ink)" style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.3}>{a.label.toUpperCase()}</text>
          )}
          {isArea && !a.label && w > 6 && h > 4 && (
            <text x={cx} y={cy} transform={rotated ? `rotate(90 ${cx} ${cy})` : undefined} textAnchor="middle" dominantBaseline="middle" fontSize={1.4} fontWeight={700} fill="var(--board-ink)" opacity={0.8}>{Math.round(area)} m²</text>
          )}
        </g>
        {r < 1 && (
          <rect x={x} y={y} width={w} height={h} rx={0.4} pathLength={1} fill="none" stroke="var(--board-ink)" strokeWidth={0.35} strokeDasharray={`${e} 1`} opacity={1 - e * 0.6} pointerEvents="none" />
        )}
        {dims && (
          <>
            <Ruler a={{ x, y }} b={{ x: x + w, y }} side={{ x: 0, y: -1.8 }} text={fmtM(w * e)} rotated={rotated} opacity={Math.min(1, r * 2)} />
            <Ruler a={{ x: x + w, y }} b={{ x: x + w, y: y + h }} side={{ x: 1.8, y: 0 }} text={fmtM(h * e)} rotated={rotated} opacity={Math.min(1, r * 2)} />
          </>
        )}
      </g>
    );
  }
  if (a.kind === "measure") {
    const d = Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y);
    const ang = Math.atan2(a.to.y - a.from.y, a.to.x - a.from.x);
    const nx = -Math.sin(ang) * 0.8, ny = Math.cos(ang) * 0.8;
    const end = { x: a.from.x + (a.to.x - a.from.x) * e, y: a.from.y + (a.to.y - a.from.y) * e };
    const mx = (a.from.x + end.x) / 2, my = (a.from.y + end.y) / 2;
    const shown = d * e;
    const pop = Math.min(1, r * 1.6);
    return (
      <g onPointerDown={onPointerDown} style={cursor}>
        <line x1={a.from.x} y1={a.from.y} x2={a.to.x} y2={a.to.y} stroke="transparent" strokeWidth={3} />
        <line x1={a.from.x} y1={a.from.y} x2={end.x} y2={end.y} stroke="var(--board-ink)" strokeWidth={selected ? 0.4 : 0.28} strokeDasharray="0.7 0.5" />
        {r < 1 && <circle cx={end.x} cy={end.y} r={0.7} fill="var(--board-ink)" opacity={0.85} />}
        {[a.from, end].map((p, i) => <line key={i} x1={p.x - nx} y1={p.y - ny} x2={p.x + nx} y2={p.y + ny} stroke="var(--board-ink)" strokeWidth={0.3} />)}
        <g transform={`translate(${mx} ${my})${rotated ? " rotate(90)" : ""} scale(${0.6 + 0.4 * pop})`} opacity={pop}>
          <rect x={-4} y={-1.6} width={8} height={3.2} rx={1.6} fill="var(--board-shadow)" opacity={0.9} />
          <text textAnchor="middle" dominantBaseline="middle" fontSize={2} fontWeight={800} fill="var(--board-ink)">{shown.toFixed(d < 10 ? 1 : 0)} M</text>
        </g>
      </g>
    );
  }
  const c = controlPoint(a.from, a.to, a.bend);
  const isLine = a.kind === "line";
  const tEnd = (isLine ? 1 : 0.94) * e;
  const tip = bezier(a.from, c, a.to, e);
  const pre = bezier(a.from, c, a.to, Math.max(0, e - 0.06));
  const ang = Math.atan2(tip.y - pre.y, tip.x - pre.x);
  const color = a.color ?? (a.kind === "pass" ? "var(--board-pass)" : a.kind === "run" || a.kind === "dribble" ? "var(--board-run)" : "var(--board-line)");
  const head = 1.4;
  const p1 = { x: tip.x - head * Math.cos(ang - 0.45), y: tip.y - head * Math.sin(ang - 0.45) };
  const p2 = { x: tip.x - head * Math.cos(ang + 0.45), y: tip.y - head * Math.sin(ang + 0.45) };
  const mid = bezier(a.from, c, a.to, 0.5);
  const steps = 36;
  const curve = Array.from({ length: steps + 1 }, (_, i) => bezier(a.from, c, a.to, (i / steps) * tEnd));
  const wavy = a.kind === "dribble" ? wavyPoints(a.from, c, a.to) : [];
  const wavyShown = wavy.slice(0, Math.max(2, Math.ceil(wavy.length * e)));
  const toPts = (ps: Pt[]) => ps.map((p) => `${p.x},${p.y}`).join(" ");
  return (
    <g onPointerDown={onPointerDown} style={cursor}>
      <path d={`M${a.from.x} ${a.from.y} Q${c.x} ${c.y} ${a.to.x} ${a.to.y}`} fill="none" stroke="transparent" strokeWidth={3} />
      {e > 0.01 && (a.kind === "dribble" ? (
        <polyline points={toPts(wavyShown)} fill="none" stroke={color} strokeWidth={selected ? 0.55 : 0.4} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <>
        {isLine && <polyline points={toPts(curve)} fill="none" stroke={color} strokeOpacity={0.25} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />}
        <polyline points={toPts(curve)} fill="none" stroke={color} strokeWidth={selected ? 0.6 : 0.42} strokeDasharray={a.kind === "run" ? "1.1 0.9" : undefined} strokeLinecap="round" strokeLinejoin="round" opacity={0.95} />
        </>
      ))}
      {props.clock !== undefined && !isLine && e > 0.3 && (
        <polyline points={toPts(a.kind === "dribble" ? wavyShown : curve)} fill="none" stroke="var(--board-ink)" strokeWidth={0.32} strokeDasharray="0.05 1.25" strokeDashoffset={-(props.clock * 3.2) % 1.3} strokeLinecap="round" opacity={0.85} pointerEvents="none" />
      )}
      {!isLine && e > 0.05 && <path d={`M${tip.x} ${tip.y} L${p1.x} ${p1.y} L${p2.x} ${p2.y} Z`} fill={color} opacity={Math.min(1, e * 1.5)} />}
      {a.label && (
        <text x={mid.x} y={mid.y - 1.4} opacity={Math.max(0, (r - 0.6) / 0.4)} transform={rotated ? `rotate(90 ${mid.x} ${mid.y})` : undefined} textAnchor="middle" fontSize={1.9} fontWeight={800} fill="var(--board-ink)" letterSpacing={0.15} style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.3}>
          {a.label.toUpperCase()}
        </text>
      )}
    </g>
  );
}

function Kit({ item, turn }: { item: BoardItem; turn?: number }) {
  const team = item.team ?? "home";
  const clipId = `kit-clip-${item.id}`;
  const shirt = "M-0.88 -1.38 L-1.36 -1.25 C-1.72 -1.16 -2.02 -0.94 -2.24 -0.66 L-2.58 0.18 Q-2.61 0.35 -2.43 0.46 L-1.7 0.92 L-1.25 0.5 L-1.12 1.42 Q0 1.66 1.12 1.42 L1.25 0.5 L1.7 0.92 L2.43 0.46 Q2.61 0.35 2.58 0.18 L2.24 -0.66 C2.02 -0.94 1.72 -1.16 1.36 -1.25 L0.88 -1.38 Q0 -0.78 -0.88 -1.38 Z";
  return (
    <g>
      {/* A compact broadcast jersey: dimensional fabric, no distracting body parts. */}
      <ellipse cx={0.42} cy={1.62} rx={2.25} ry={0.64} fill="var(--board-shadow)" opacity={0.38} />
      <ellipse cx={0.08} cy={1.42} rx={1.5} ry={0.38} fill="var(--board-shadow)" opacity={0.66} />
      <g transform={turn !== undefined ? `rotate(${turn.toFixed(1)} 0 0.1)` : undefined}>
        <path d={shirt} transform="translate(0.14 0.24)" fill="var(--board-shadow)" opacity={0.72} />
        <path d={shirt} fill={`url(#kit-${team})`} stroke="var(--board-shadow)" strokeWidth={0.14} strokeLinejoin="round" />
        <defs><clipPath id={clipId}><path d={shirt} /></clipPath></defs>
        <g clipPath={`url(#${clipId})`} pointerEvents="none">
          <path d={shirt} fill="url(#kit-fabric)" />
          <rect x={-2.7} y={-1.55} width={5.4} height={1.75} fill="url(#kit-sheen)" />
          <path d="M-1.22 -0.12 Q-0.82 0.52 -0.96 1.42 M1.22 -0.12 Q0.82 0.52 0.96 1.42" fill="none" stroke="var(--board-shadow)" strokeWidth={0.2} strokeLinecap="round" opacity={0.48} />
          <path d="M-0.72 -0.5 Q-0.5 0.1 -0.58 1.32 M0.72 -0.5 Q0.5 0.1 0.58 1.32" fill="none" stroke="var(--board-ink)" strokeWidth={0.1} strokeLinecap="round" opacity={0.13} />
          <path d="M-1.2 1.18 Q0 1.46 1.2 1.18 L1.2 1.65 L-1.2 1.65 Z" fill="var(--board-shadow)" opacity={0.2} />
        </g>
        {/* Fine shoulder seams, cuff piping and a recessed collar keep it premium at full-pitch scale. */}
        <path d="M-0.92 -1.31 Q-1.25 -0.82 -1.38 -0.35 M0.92 -1.31 Q1.25 -0.82 1.38 -0.35" fill="none" stroke="var(--board-ink)" strokeWidth={0.11} strokeLinecap="round" opacity={0.25} />
        <path d="M-2.45 0.3 L-1.73 0.79 M2.45 0.3 L1.73 0.79" fill="none" stroke={teamHi(item.team)} strokeWidth={0.16} strokeLinecap="round" opacity={0.88} />
        <path d="M-0.88 -1.38 Q0 -0.78 0.88 -1.38" fill="none" stroke="var(--board-shadow)" strokeWidth={0.34} strokeLinecap="round" />
        <path d="M-0.84 -1.4 Q0 -0.87 0.84 -1.4" fill="none" stroke={teamHi(item.team)} strokeWidth={0.15} strokeLinecap="round" />
        <path d="M-1.08 1.35 Q0 1.57 1.08 1.35" fill="none" stroke={teamHi(item.team)} strokeWidth={0.1} strokeLinecap="round" opacity={0.32} />
      </g>
      {/* The squad number stays upright and dominant while the shirt turns with the run. */}
      <text y={0.48} textAnchor="middle" dominantBaseline="central" fontSize={1.32} fontWeight={900} fill={teamNum(item.team)} stroke="var(--board-shadow)" strokeWidth={0.12} style={{ paintOrder: "stroke" }}>{item.number ?? ""}</text>
    </g>
  );
}

function Token({ item, photo, turn }: { item: BoardItem; photo?: string; turn?: number }) {
  // Broadcast puck: team-coloured aura on the turf, dark polished glass core,
  // bright team ring and a sleek facing chevron, clean at full-pitch scale.
  const gid = `g-${item.team ?? "home"}`;
  const col = teamFill(item.team);
  return (
    <g>
      <ellipse cx={0.35} cy={1.55} rx={2.05} ry={0.7} fill="var(--board-shadow)" opacity={0.5} />
      <circle r={2.25} fill={col} opacity={0.16} pointerEvents="none" />
      <circle r={2.02} fill="none" stroke={col} strokeOpacity={0.45} strokeWidth={0.12} pointerEvents="none" />
      {turn !== undefined && (
        <path transform={`rotate(${turn.toFixed(1)})`} d="M-0.62 -2.02 L0 -2.72 L0.62 -2.02 L0 -2.24 Z" fill={col} stroke="var(--board-shadow)" strokeWidth={0.06} strokeLinejoin="round" pointerEvents="none" />
      )}
      <circle cy={0.16} r={1.74} fill="var(--board-shadow)" />
      <circle r={1.74} fill="url(#token-metal)" />
      <circle r={1.56} fill={col} />
      <circle r={1.38} fill="var(--board-shadow)" opacity={0.88} />
      <circle r={1.38} fill={`url(#${gid})`} opacity={0.32} />
      <circle r={1.38} fill="url(#token-glass)" pointerEvents="none" />
      <path d="M-1.05 -0.78 A1.32 1.32 0 0 1 0.62 -1.22" fill="none" stroke="var(--board-ink)" strokeWidth={0.12} strokeLinecap="round" opacity={0.55} pointerEvents="none" />
      {photo ? (
        <>
          <defs><clipPath id={`ph-${item.id}`}><circle r={1.3} /></clipPath></defs>
          <image href={photo} x={-1.3} y={-1.3} width={2.6} height={2.6} preserveAspectRatio="xMidYMid slice" clipPath={`url(#ph-${item.id})`} />
          <circle r={1.3} fill="url(#token-glass)" opacity={0.35} pointerEvents="none" />
          {item.number != null && (
            <g transform="translate(1.3 1.2)">
              <circle cy={0.08} r={0.7} fill="var(--board-shadow)" />
              <circle r={0.66} fill={col} stroke="var(--board-ink)" strokeWidth={0.1} />
              <text textAnchor="middle" dominantBaseline="central" fontSize={0.72} fontWeight={900} fill={teamNum(item.team)} stroke="var(--board-shadow)" strokeWidth={0.06} style={{ paintOrder: "stroke" }}>{item.number}</text>
            </g>
          )}
        </>
      ) : (
        <text y={0.08} textAnchor="middle" dominantBaseline="central" fontSize={1.45} fontWeight={900} fill="var(--board-ink)" stroke="var(--board-shadow)" strokeWidth={0.1} style={{ paintOrder: "stroke" }}>{item.number ?? ""}</text>
      )}
    </g>
  );
}

/** Overload / numerical-superiority zone: rounded hull around the linked players plus an optional count badge. */
function OverloadShape({ points, selected, color, badge, rotated, onPointerDown, reveal = 1 }: { points: Pt[]; selected?: boolean; color?: string; badge?: string; rotated?: boolean; onPointerDown?: (e: React.PointerEvent) => void; reveal?: number }) {
  if (points.length === 0 || reveal <= 0) return null;
  const e = easeOut(reveal);
  const cx = points.reduce((a, p) => a + p.x, 0) / points.length, cy = points.reduce((a, p) => a + p.y, 0) / points.length;
  const sc = 0.85 + 0.15 * e;
  const bp = Math.min(1, Math.max(0, (reveal - 0.45) / 0.55));
  const bs = bp <= 0 ? 0 : 1 + 0.18 * Math.sin(bp * Math.PI) * (1 - bp * 0.4);
  const hull = overloadHull(points);
  const value = hull.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const col = color ?? "var(--board-spot)";
  const ink = color?.startsWith("#") ? contrastInk(color) : "#0f172a";
  // badge sits just outside the hull edge that faces the top of the screen
  const top = hull.reduce((b, p) => (rotated ? p.x > b.x : p.y < b.y) ? p : b, hull[0]);
  const at = rotated ? { x: top.x + 1.9, y: top.y } : { x: top.x, y: top.y - 1.9 };
  const bw = badge ? badge.length * 0.95 + 1.8 : 0;
  return (
    <g onPointerDown={onPointerDown} style={{ cursor: onPointerDown ? "pointer" : undefined }} opacity={e} transform={reveal < 1 ? `translate(${cx} ${cy}) scale(${sc}) translate(${-cx} ${-cy})` : undefined}>
      <polygon points={value} fill={col} fillOpacity={0.2} stroke={col} strokeOpacity={0.25} strokeWidth={1.6} strokeLinejoin="round" />
      <polygon points={value} fill="none" stroke={col} strokeWidth={selected ? 0.5 : 0.34} strokeDasharray="1.2 0.7" strokeLinecap="round" strokeLinejoin="round" />
      {selected && <polygon points={value} fill="none" stroke="var(--board-ink)" strokeWidth={0.9} opacity={0.3} strokeLinejoin="round" pointerEvents="none" />}
      {badge && (
        <g transform={`translate(${at.x} ${at.y})${rotated ? " rotate(90)" : ""}${reveal < 1 ? ` scale(${bs})` : ""}`} pointerEvents="none">
          <rect x={-bw / 2} y={-1.15} width={bw} height={2.3} rx={1.15} fill="var(--board-shadow)" opacity={0.5} transform="translate(0.15 0.2)" />
          <rect x={-bw / 2} y={-1.15} width={bw} height={2.3} rx={1.15} fill={col} />
          <text textAnchor="middle" dominantBaseline="central" fontSize={1.45} fontWeight={800} fill={ink} letterSpacing={0.05}>{badge}</text>
        </g>
      )}
    </g>
  );
}

export function FormationMarkingShape({ points, style, selected, color, badge, rotated, onPointerDown, reveal = 1 }: { points: Pt[]; style: FormationMarkingStyle; selected?: boolean; color?: string; badge?: string; rotated?: boolean; onPointerDown?: (e: React.PointerEvent) => void; reveal?: number }) {
  if (style === "overload") return <OverloadShape points={points} selected={selected} color={color} badge={badge} rotated={rotated} onPointerDown={onPointerDown} reveal={reveal} />;
  if (points.length < 2 || reveal <= 0) return null;
  const re = easeOut(reveal);
  if (style === "man") {
    const col = color ?? "#facc15";
    return (
      <g onPointerDown={onPointerDown} style={{ cursor: onPointerDown ? "pointer" : undefined }} opacity={Math.min(1, reveal * 3)}>
        {manPairs(points).map(([m, t], i) => {
          const len = Math.hypot(t.x - m.x, t.y - m.y);
          const mx = (m.x + t.x) / 2, my = (m.y + t.y) / 2;
          return (
            <g key={i}>
              <line x1={m.x} y1={m.y} x2={t.x} y2={t.y} stroke="transparent" strokeWidth={2.4} />
              <line x1={m.x} y1={m.y} x2={m.x + (t.x - m.x) * re} y2={m.y + (t.y - m.y) * re} stroke={col} strokeOpacity={0.25} strokeWidth={1} strokeLinecap="round" pointerEvents="none" />
              <line x1={m.x} y1={m.y} x2={m.x + (t.x - m.x) * re} y2={m.y + (t.y - m.y) * re} stroke={col} strokeWidth={selected ? 0.42 : 0.3} strokeDasharray="0.9 0.55" strokeLinecap="round" />
              <circle cx={t.x} cy={t.y} r={2.2} fill="none" stroke={col} strokeWidth={0.28} strokeDasharray="0.5 0.45" pointerEvents="none" />
              <g transform={`translate(${mx} ${my})${rotated ? " rotate(90)" : ""}`} pointerEvents="none" opacity={re}>
                <rect x={-2.3} y={-0.85} width={4.6} height={1.7} rx={0.85} fill="#0b0f14" fillOpacity={0.82} stroke={col} strokeWidth={0.15} />
                <text textAnchor="middle" dominantBaseline="central" fontSize={1} fontWeight={800} fill="#ffffff">{len.toFixed(1)} m</text>
              </g>
            </g>
          );
        })}
      </g>
    );
  }
  if (style === "beam") {
    const d = smoothPath(points);
    const col = color ?? "var(--board-spot)";
    const tr = reveal < 1 ? { pathLength: 1, strokeDasharray: `${re} 1` } : {};
    return (
      <g onPointerDown={onPointerDown} style={{ cursor: onPointerDown ? "pointer" : undefined }} opacity={Math.min(1, reveal * 3)}>
        <path d={d} fill="none" stroke="transparent" strokeWidth={2.6} />
        <path d={d} fill="none" stroke={col} strokeOpacity={0.18} strokeWidth={2.2} strokeLinecap="round" pointerEvents="none" {...tr} />
        <path d={d} fill="none" stroke={col} strokeOpacity={0.4} strokeWidth={1.1} strokeLinecap="round" pointerEvents="none" {...tr} />
        <path d={d} fill="none" stroke={col} strokeWidth={selected ? 0.55 : 0.4} strokeLinecap="round" {...tr} />
        <path d={d} fill="none" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={0.12} strokeLinecap="round" pointerEvents="none" {...tr} />
      </g>
    );
  }
  // lines trace player-to-player; shaded fill fades in behind the traced outline
  const trace = reveal < 1 ? { pathLength: 1, strokeDasharray: `${re} 1` } : {};
  const value = points.map((p) => `${p.x},${p.y}`).join(" ");
  const filled = style === "filled" && points.length >= 3;
  const col = color ?? "var(--board-spot)";
  const sw = selected ? 0.5 : 0.34;
  return (
    <g onPointerDown={onPointerDown} style={{ cursor: onPointerDown ? "pointer" : undefined }} opacity={Math.min(1, reveal * 3)}>
      {filled && <polygon points={value} fill={col} opacity={0.18 * re} />}
      {filled ? <polygon points={value} fill="none" stroke={col} strokeOpacity={0.22} strokeWidth={1.4} strokeLinejoin="round" pointerEvents="none" /> : <polyline points={value} fill="none" stroke={col} strokeOpacity={0.22} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />}
      {filled ? <polygon points={value} fill="transparent" stroke="transparent" strokeWidth={2.4} /> : <polyline points={value} fill="none" stroke="transparent" strokeWidth={2.4} />}
      {selected && (filled ? <polygon points={value} fill="none" stroke="var(--board-ink)" strokeWidth={0.9} opacity={0.35} strokeLinejoin="round" /> : <polyline points={value} fill="none" stroke="var(--board-ink)" strokeWidth={0.9} opacity={0.35} strokeLinecap="round" strokeLinejoin="round" />)}
      {filled ? (
        <polygon points={value} fill="none" stroke={col} strokeWidth={sw} strokeLinejoin="round" {...trace} />
      ) : (
        <polyline points={value} fill="none" stroke={col} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" {...trace} />
      )}
    </g>
  );
}

/** Ceiling spotlight beam in screen space: lamp at the very top of the frame, cone down onto the player. */
export function CeilingBeam({ x, y, top, k = 1 }: { x: number; y: number; top: number; k?: number }) {
  const bw = 4.2 * k, tw = 1.1 * k;
  const by = y + 1.2 * k;
  return (
    <g pointerEvents="none" style={{ mixBlendMode: "screen" }}>
      <polygon points={`${x - tw},${top} ${x + tw},${top} ${x + bw},${by} ${x - bw},${by}`} fill="url(#spot-beam)" filter="url(#spot-soft)" />
      <polygon points={`${x - tw * 0.4},${top} ${x + tw * 0.4},${top} ${x + bw * 0.5},${by} ${x - bw * 0.5},${by}`} fill="url(#spot-core)" />
      <ellipse cx={x} cy={top} rx={2.2 * k} ry={0.9 * k} fill="#ffffff" opacity={0.9} filter="url(#spot-soft)" />
    </g>
  );
}

function PulseRings({ clock }: { clock?: number }) {
  const ring = (offset: number, i: number) => {
    if (clock === undefined) {
      return (
        <circle key={i} r={2.6} fill="none" stroke="var(--board-ink)" strokeWidth={0.22}>
          <animate attributeName="r" values="2.5;4.6" dur="1.5s" begin={`${offset * 1.5}s`} repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.95;0" dur="1.5s" begin={`${offset * 1.5}s`} repeatCount="indefinite" />
        </circle>
      );
    }
    const ph = ((clock / 1.5 + offset) % 1 + 1) % 1;
    return <circle key={i} r={2.5 + ph * 2.1} fill="none" stroke="var(--board-ink)" strokeWidth={0.22} opacity={0.95 * (1 - ph)} />;
  };
  return (
    <g pointerEvents="none">
      <circle r={2.75} fill="none" stroke="var(--board-ink)" strokeWidth={0.5} opacity={0.25} filter="url(#spot-soft)" />
      <circle r={2.65} fill="none" stroke="var(--board-ink)" strokeWidth={0.18} opacity={0.9} />
      {ring(0, 0)}
      {ring(0.5, 1)}
    </g>
  );
}

function RosterCard({ item, photos, reveal = 1 }: { item: BoardItem; photos?: Record<string, string>; reveal?: number }) {
  const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return 1 - Math.pow(1 - c, 3); };
  const size = (item.textSize ?? 2) * 1.5;
  const rows = sortRosterRows(item.roster ?? []);
  const hex = item.color && item.color.startsWith("#") ? item.color : "#facc15";
  const w = size * 15;
  const h = rosterCardHeight(rows.length, size);
  const rh = size * 1.45;
  const title = (item.label || "BENCH").toUpperCase();
  return (
    <g transform={`translate(${-w / 2} ${-h / 2})`}>
      <rect x={0.3} y={0.4} width={w} height={h} rx={size * 0.5} fill="var(--board-shadow)" opacity={0.5 * ease(reveal * 4)} />
      <rect x={-0.35} y={-0.35} width={w + 0.7} height={h + 0.7} rx={size * 0.5 + 0.35} fill="none" stroke={hex} strokeOpacity={0.22 * ease(reveal * 3)} strokeWidth={0.7} filter="url(#spot-soft)" />
      <g opacity={ease(reveal * 4)}>
        <rect width={w} height={h} rx={size * 0.5} fill="#0b1220" fillOpacity={0.88} stroke={hex} strokeOpacity={0.45} strokeWidth={0.12} />
        <rect x={0.15} y={0.15} width={w - 0.3} height={size * 1.2} rx={size * 0.45} fill="#ffffff" opacity={0.05} />
      </g>
      <rect x={0} y={0} width={w * ease(reveal * 3)} height={size * 0.14} rx={size * 0.07} fill={hex} opacity={0.9} />
      <g opacity={ease((reveal - 0.08) * 5)} transform={`translate(${-size * 1.5 * (1 - ease((reveal - 0.08) * 5))} 0)`}>
        <rect width={size * 0.3} height={size * 2} x={size * 0.6} y={size * 0.5} rx={size * 0.1} fill={hex} />
        <text x={size * 1.3} y={size * 1.5} fontSize={size * 0.95} fontWeight={900} fill="#ffffff" letterSpacing={size * 0.08}>{title}</text>
      </g>
      {rows.length === 0 && <text x={size * 1.3} y={size * 3.3} fontSize={size * 0.6} fill="#ffffff" opacity={0.6}>Pick players in the side panel</text>}
      {rows.map((r, i) => {
        const y = size * 2.6 + i * rh;
        const cy = y + rh / 2;
        const ph = r.photoPath ? photos?.[r.photoPath] : undefined;
        const cid = `rc-${item.id}-${i}`;
        const pr = rh * 0.38;
        const span = 0.55 / Math.max(1, rows.length);
        const t = ease((reveal - 0.2 - i * span) / 0.22);
        return (
          <g key={i} opacity={t} transform={`translate(${-size * 2 * (1 - t)} 0)`}>
            {i > 0 && <line x1={size * 0.6} x2={w - size * 0.6} y1={y} y2={y} stroke="#ffffff" strokeOpacity={0.08} strokeWidth={0.06} />}
            <text x={size * 1.6} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={size * 0.7} fontWeight={900} fill={hex}>{r.number ?? ""}</text>
            <circle cx={size * 3.3} cy={cy} r={pr} fill="#334155" />
            {ph ? (<>
              <defs><clipPath id={cid}><circle cx={size * 3.3} cy={cy} r={pr} /></clipPath></defs>
              <image href={ph} x={size * 3.3 - pr} y={cy - pr} width={pr * 2} height={pr * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${cid})`} />
            </>) : <text x={size * 3.3} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={size * 0.5} fontWeight={800} fill="#ffffff" opacity={0.8}>{r.name.slice(0, 1).toUpperCase()}</text>}
            <text x={size * 4.4} y={cy} dominantBaseline="central" fontSize={size * 0.68} fontWeight={700} fill="#ffffff">{r.name.length > 20 ? r.name.slice(0, 19) + "…" : r.name}</text>
            {r.position && <>
              <rect x={w - size * 3} y={cy - size * 0.42} width={size * 2.3} height={size * 0.84} rx={size * 0.2} fill={hex} fillOpacity={0.2} stroke={hex} strokeWidth={0.06} />
              <text x={w - size * 1.85} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={size * 0.5} fontWeight={800} fill={hex}>{r.position}</text>
            </>}
          </g>
        );
      })}
    </g>
  );
}

function TextItem({ item, reveal, photos }: { item: BoardItem; reveal: number; photos?: Record<string, string> }) {
  const fx = item.textFx ?? "none";
  const style = textStyleOf(item);
  const ent = textEntrance(fx, reveal);
  if (style === "roster") return <RosterCard item={item} photos={photos} reveal={reveal} />;
  const raw = style === "count" ? item.label || "2 v 2" : (item.label || "TEXT").toUpperCase();
  const label = fx === "type" ? raw.slice(0, Math.ceil(raw.length * Math.min(1, reveal * 1.15))) : raw;
  const size = item.textSize ?? 2;
  const hex = item.color && item.color.startsWith("#") ? item.color : "#facc15";
  const col = item.color ?? "var(--board-pass)";
  const w = raw.length * size * 0.66 + size;
  let body;
  if (style === "card") {
    const title = label;
    const sub = item.subtitle ?? "";
    const tw = Math.max(raw.length * size * 0.62, sub.length * size * 0.36) + size * 2.2;
    const th = size * (sub ? 2.9 : 1.9);
    body = (
      <>
        <rect x={-tw / 2 - 0.4} y={-th / 2 - 0.4} width={tw + 0.8} height={th + 0.8} rx={size * 0.5} fill="none" stroke={hex} strokeOpacity={0.25} strokeWidth={0.9} />
        <rect x={-tw / 2} y={-th / 2} width={tw} height={th} rx={size * 0.4} fill="var(--board-shadow)" fillOpacity={0.88} stroke={hex} strokeWidth={0.22} />
        <rect x={-tw / 2 + size * 0.45} y={-th / 2 + size * 0.4} width={size * 0.16} height={th - size * 0.8} rx={size * 0.08} fill={hex} />
        <text x={-tw / 2 + size * 0.95} y={sub ? -th / 2 + size * 1.25 : 0} dominantBaseline={sub ? undefined : "central"} fontSize={size} fontWeight={900} fill={hex} letterSpacing={size * 0.04}>{title}</text>
        {sub && <text x={-tw / 2 + size * 0.95} y={-th / 2 + size * 2.3} fontSize={size * 0.6} fontWeight={600} fill="var(--board-ink)" opacity={Math.min(1, reveal * 1.6)}>{sub}</text>}
      </>
    );
  } else if (style === "status") {
    const ink = contrastInk(hex);
    const h = size * 1.4, bw = w;
    body = (
      <>
        {item.subtitle && <text y={-h / 2 - size * 0.35} textAnchor="middle" fontSize={size * 0.5} fontWeight={700} fill="var(--board-ink)" opacity={0.7} letterSpacing={size * 0.12}>{item.subtitle.toUpperCase()}</text>}
        <rect x={-bw / 2} y={-h / 2} width={bw} height={h} rx={size * 0.25} fill={hex} />
        <text textAnchor="middle" dominantBaseline="central" fontSize={size * 0.85} fontWeight={900} fill={ink}>{label}</text>
      </>
    );
  } else if (style === "pill" || style === "pointer" || style === "count") {
    const ink = contrastInk(hex);
    const h = size * 1.7;
    const bw = style === "count" ? Math.max(w * 0.9, h * 1.6) : w + size * 0.8;
    const rx = style === "count" ? size * 0.35 : h / 2;
    body = (
      <>
        <rect x={-bw / 2 + 0.25} y={-h / 2 + 0.35} width={bw} height={h} rx={rx} fill="var(--board-shadow)" opacity={0.55} />
        {style === "pointer" && <path d={`M${-size * 0.45} ${h / 2 - 0.05} L0 ${h / 2 + size * 0.75} L${size * 0.45} ${h / 2 - 0.05} Z`} fill={hex} />}
        <rect x={-bw / 2} y={-h / 2} width={bw} height={h} rx={rx} fill={hex} />
        <rect x={-bw / 2} y={-h / 2} width={bw} height={h / 2} rx={rx} fill="#ffffff" opacity={0.14} />
        <text textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight={900} fill={ink} letterSpacing={size * 0.08}>{label}</text>
      </>
    );
  } else if (style === "painted") {
    body = <text textAnchor="middle" dominantBaseline="central" fontSize={size * 1.8} fontWeight={900} fill={col} letterSpacing={size * 0.18} opacity={0.6}>{label}</text>;
  } else {
    body = (
      <>
        {item.textBg && <rect x={-w / 2} y={-size * 0.95} width={w} height={size * 1.6} rx={size * 0.35} fill="var(--board-shadow)" opacity={0.85} />}
        <text textAnchor="middle" fontSize={size} fontWeight={800} fill={col} letterSpacing={size * 0.1} style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.3}>{label}</text>
      </>
    );
  }
  return (
    <g opacity={ent.op} transform={`translate(${ent.dx} ${ent.dy}) scale(${Math.max(0, ent.scale)})`}>
      {body}
    </g>
  );
}

function ConeShape({ color, tall }: { color: string; tall: boolean }) {
  if (!tall) {
    return (
      <g>
        <ellipse cx={0.25} cy={0.35} rx={1.05} ry={0.75} fill="var(--board-shadow)" opacity={0.8} />
        <circle r={0.95} fill={color} />
        <circle r={0.95} fill="url(#eq-shade-r)" />
        <circle r={0.62} fill="none" stroke="var(--board-shadow)" strokeWidth={0.08} opacity={0.5} />
        <circle r={0.28} fill="var(--board-shadow)" opacity={0.85} />
        <path d="M-0.7 -0.45 A0.85 0.85 0 0 1 0.2 -0.85" fill="none" stroke="#ffffff" strokeWidth={0.12} strokeLinecap="round" opacity={0.7} />
      </g>
    );
  }
  return (
    <g>
      <ellipse cx={0.6} cy={0.35} rx={1.5} ry={0.5} fill="var(--board-shadow)" opacity={0.75} />
      <path d="M-1.15 0 L-1.15 0.32 Q0 0.75 1.15 0.32 L1.15 0 Z" fill={color} />
      <path d="M-1.15 0 L-1.15 0.32 Q0 0.75 1.15 0.32 L1.15 0 Z" fill="url(#eq-shade-h)" />
      <ellipse cx={0} cy={0} rx={1.15} ry={0.38} fill={color} />
      <path d="M-0.85 0 L-0.16 -2.7 Q0 -2.82 0.16 -2.7 L0.85 0 Q0 0.32 -0.85 0 Z" fill={color} />
      <path d="M-0.85 0 L-0.16 -2.7 Q0 -2.82 0.16 -2.7 L0.85 0 Q0 0.32 -0.85 0 Z" fill="url(#eq-shade-h)" />
      <path d="M-0.55 -1.15 L0.55 -1.15 L0.42 -1.7 L-0.42 -1.7 Z" fill="#ffffff" opacity={0.85} />
      <path d="M-0.38 -0.4 L-0.1 -2.4" stroke="#ffffff" strokeWidth={0.1} strokeLinecap="round" opacity={0.55} />
    </g>
  );
}

/** Running motion: two faint, short speed streaks and a light footstep puff — kept subtle. */
/** Body facing: a soft arc + nose on the token's rim that turns with the run; the number never rotates. */
function FacingVisor({ p, angle }: { p: Pt; angle: number }) {
  const deg = (angle * 180) / Math.PI;
  return (
    <g pointerEvents="none" transform={`translate(${p.x} ${p.y}) rotate(${deg})`} style={{ transition: "transform 120ms linear" }}>
      <path d="M1.75 -1.55 A2.35 2.35 0 0 1 1.75 1.55" fill="none" stroke="var(--board-ink)" strokeWidth={0.38} strokeLinecap="round" opacity={0.9} />
      <path d="M2.55 -0.5 L3.25 0 L2.55 0.5 Z" fill="var(--board-ink)" opacity={0.9} />
    </g>
  );
}

function RunMotion({ p, v, clock }: { p: Pt; v: Pt; clock: number }) {
  const sp = Math.hypot(v.x, v.y);
  if (sp < 2) return null;
  const ux = v.x / sp, uy = v.y / sp;
  const len = Math.min(2.6, sp * 0.22);
  const nx = -uy, ny = ux;
  const lines = [-0.55, 0.55].map((o, i) => {
    const sx = p.x - ux * 2.3 + nx * o, sy = p.y - uy * 2.3 + ny * o;
    return <line key={i} x1={sx} y1={sy} x2={sx - ux * len} y2={sy - uy * len} stroke="var(--board-ink)" strokeWidth={0.18} strokeLinecap="round" opacity={0.2} />;
  });
  const step = Math.floor(clock * 5);
  const age = clock * 5 - step;
  const side = step % 2 ? 0.45 : -0.45;
  const d = 1.8 + age * 0.8;
  const dust = <circle cx={p.x - ux * d + nx * side} cy={p.y - uy * d + ny * side} r={0.18 + age * 0.12} fill="var(--board-ink)" opacity={Math.max(0, 0.12 - age * 0.1)} />;
  return <g pointerEvents="none">{lines}{dust}</g>;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _unused = [RunMotion, FacingVisor];
export function ItemShape({ item, p, style, lift = 0, trail, selected, spot, pulse, clock, photo, reveal = 1, rotated, labelMode = "both", stand = false, tilt = 1, motion, facing, inNet = false, photos, playerScale = 1, ballScale = 1 }: { playerScale?: number; ballScale?: number; photos?: Record<string, string>; inNet?: boolean; tilt?: number; facing?: number; motion?: Pt; item: BoardItem; p: Pt; style: PlayerStyle; lift?: number; trail?: Pt[]; selected?: boolean; spot?: boolean; pulse?: boolean; clock?: number; photo?: string; reveal?: number; rotated?: boolean; labelMode?: LabelMode; stand?: boolean }) {
  const wantsPhoto = labelMode === "photo" || labelMode === "photo-name";
  const usePhoto = item.kind === "player" && wantsPhoto && !!photo;
  const showNum = labelMode === "both" || labelMode === "number" || (wantsPhoto && !photo);
  const showName = labelMode === "both" || labelMode === "name" || labelMode === "photo-name";
  const shown: BoardItem = item.kind === "player" && !showNum && !usePhoto ? { ...item, number: undefined } : usePhoto && labelMode === "photo-name" ? { ...item, number: undefined } : item;
  const ec = equipColor(item.color);
  const tall = item.variant === "tall" || stand || (item.kind === "cone" && item.variant !== "flat");
  const standScale = stand && !["cone", "text", "pole", "mannequin", "hurdle"].includes(item.kind);
  // running gait: bounce + stride sway scaled by speed (short runs subtle, long runs a little stronger)
  const sp = motion && item.kind === "player" ? Math.hypot(motion.x, motion.y) : 0;
  const gait = sp > 0.4 ? Math.min(1, 0.35 + sp / 14) : 0;
  const sprint = sprintLevel(sp);
  const ph = (clock ?? 0) * (7 + Math.min(5, sp * 0.3) + 4 * sprintLevel(sp));
  const bob = gait ? -Math.abs(Math.sin(ph)) * (0.07 + 0.16 * gait) : 0;
  const sway = gait ? Math.sin(ph) * (0.7 + 1.1 * gait) : 0;
  // body facing: shirt / shading turns with the run; the number stays upright
  const turn = item.kind === "player" && facing !== undefined ? (facing * 180) / Math.PI + 90 - (rotated ? 90 : 0) - sway : undefined;
  return (
    <g>
      {item.kind === "player" && item.heat && (
        <g pointerEvents="none">
          <circle cx={p.x} cy={p.y + 1} r={4.2 * playerScale} fill="#f97316" opacity={0.14} />
          <circle cx={p.x} cy={p.y + 1} r={2.8 * playerScale} fill="#f97316" opacity={0.22} />
          <circle cx={p.x} cy={p.y + 1} r={1.5 * playerScale} fill="#ef4444" opacity={0.45} />
        </g>
      )}
      {item.kind === "player" && motion && sprint > 0 && (() => {
        const ux = -motion.x / sp, uy = -motion.y / sp;
        return (
          <g pointerEvents="none">
            {[1, 2, 3].map((k) => (
              <ellipse key={`gh${k}`} cx={p.x + ux * k * 1.15} cy={p.y + uy * k * 1.15} rx={1.5 * playerScale} ry={1.1 * playerScale} transform={`rotate(${(Math.atan2(uy, ux) * 180) / Math.PI} ${p.x + ux * k * 1.15} ${p.y + uy * k * 1.15})`} fill={teamFill(item.team)} opacity={sprint * (0.3 - k * 0.08)} />
            ))}
            {[-0.9, 0.9].map((off, i) => (
              <line key={`sl${i}`} x1={p.x + ux * 2 - uy * off} y1={p.y + uy * 2 + ux * off} x2={p.x + ux * (2 + 2.6 * sprint) - uy * off} y2={p.y + uy * (2 + 2.6 * sprint) + ux * off} stroke="var(--board-ink)" strokeWidth={0.16} strokeLinecap="round" opacity={0.35 * sprint} />
            ))}
          </g>
        );
      })()}
      {item.kind === "ball" && trail && trail.length > 1 && (
        <g>
          {trail.slice(1).map((t, i, arr) => {
            const prev = trail[i];
            const f = (i + 1) / arr.length;
            return <line key={`l${i}`} x1={prev.x} y1={prev.y - lift * 2} x2={t.x} y2={t.y - lift * 2} stroke="var(--board-ink)" strokeWidth={0.25 + f * 1.1} strokeLinecap="round" opacity={f * 0.45} />;
          })}
          {trail.filter((_, i) => i % 3 === 0).map((t, i, arr) => {
            const f = (i + 1) / arr.length;
            return <circle key={`g${i}`} cx={t.x} cy={t.y - lift * 2} r={0.75 * f} fill="var(--board-ink)" opacity={f * 0.18} />;
          })}
        </g>
      )}
      {item.kind === "player" && motion && sp > 1.5 && (() => {
        const ux = -motion.x / sp, uy = -motion.y / sp;
        const gap = Math.min(1.1, 0.35 + sp * 0.05);
        const o = Math.min(0.3, (sp - 1.5) / 20);
        return (
          <g pointerEvents="none">
            {[1, 2, 3].map((k) => <circle key={k} cx={p.x + ux * gap * k} cy={p.y + uy * gap * k} r={1.75 - k * 0.22} fill="var(--board-ink)" opacity={o * (1 - k * 0.28)} />)}
          </g>
        );
      })()}
      {item.kind === "ball" && motion && (() => {
        const sp = Math.hypot(motion.x, motion.y);
        if (sp < 3) return null;
        const ux = -motion.x / sp, uy = -motion.y / sp;
        const len = Math.min(3.2, sp * 0.09);
        const o = Math.min(0.55, (sp - 3) / 25);
        const by = p.y - lift * 2;
        return (
          <g pointerEvents="none">
            {[-0.45, 0, 0.45].map((off, i) => {
              const sx = p.x + ux * 1.3 - uy * off, sy = by + uy * 1.3 + ux * off;
              const l = len * (i === 1 ? 1 : 0.65);
              return <line key={i} x1={sx} y1={sy} x2={sx + ux * l} y2={sy + uy * l} stroke="var(--board-ink)" strokeWidth={i === 1 ? 0.22 : 0.14} strokeLinecap="round" opacity={o * (i === 1 ? 1 : 0.6)} />;
            })}
          </g>
        );
      })()}
      <g transform={`translate(${p.x} ${p.y + bob})${sway ? ` rotate(${sway.toFixed(2)})` : ""}${rotated ? " rotate(90)" : ""}${standScale ? ` translate(0 1.5) scale(1 ${(1 / tilt).toFixed(3)}) translate(0 -1.5)` : ""}${item.angle && item.kind !== "player" && item.kind !== "ball" && item.kind !== "text" ? ` rotate(${item.angle})` : ""}`}>
        {spot && (
          <g pointerEvents="none">
            <ellipse cx={0} cy={1.2} rx={4.8} ry={2} fill="url(#spot-pool)" />
            <ellipse cx={0} cy={1.2} rx={3.9} ry={1.5} fill="none" stroke="#ffffff" strokeWidth={0.12} opacity={0.5} />
          </g>
        )}
        {pulse && <PulseRings clock={clock} />}
        {selected && <circle r={item.kind === "player" ? 3 * playerScale : item.kind === "ball" ? 3 * Math.max(0.7, ballScale) : 3} fill="none" stroke="var(--board-pass)" strokeWidth={0.25} strokeDasharray="0.6 0.4" />}
        {item.kind === "player" && <g transform={`scale(${(1.35 * playerScale).toFixed(3)})`}>{style === "kit" && !usePhoto ? <Kit item={shown} turn={turn} /> : <Token item={shown} photo={usePhoto ? photo : undefined} turn={turn} />}</g>}
        {item.kind === "player" && showName && item.label && (
          <text y={-2.9 * playerScale} textAnchor="middle" fontSize={1.3 * Math.max(0.75, playerScale)} fontWeight={700} fill="var(--board-ink)" style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.25}>
            {item.label.toUpperCase()}
          </text>
        )}
        {item.kind === "ball" && (
          <g transform={ballScale !== 1 ? `scale(${ballScale.toFixed(3)})` : undefined}>
            <ellipse cx={0.4 + lift * 1.5} cy={0.7 + lift * 1.2} rx={0.75 - lift * 0.2} ry={0.3} fill="var(--board-shadow)" />
            <g transform={`translate(0 ${-lift * 2}) scale(${1.5 * (1 + lift * 0.35)})`}>
              <defs>
                <radialGradient id={`ballshade-${item.id}`} cx="35%" cy="30%" r="75%">
                  <stop offset="0%" stopColor="var(--board-ink)" />
                  <stop offset="70%" stopColor="var(--board-ink)" stopOpacity={0.92} />
                  <stop offset="100%" stopColor="var(--board-shorts)" stopOpacity={0.55} />
                </radialGradient>
                <clipPath id={`ballclip-${item.id}`}><circle r={0.8} /></clipPath>
              </defs>
              <circle r={0.8} fill={`url(#ballshade-${item.id})`} />
              <g clipPath={`url(#ballclip-${item.id})`}><g transform={motion ? `rotate(${((clock ?? 0) * Math.hypot(motion.x, motion.y) * 25) % 360})` : undefined} fill="var(--board-shorts)" stroke="var(--board-shorts)" strokeWidth={0.04} strokeLinejoin="round">
                <path d="M0 -0.26 L0.25 -0.08 L0.155 0.21 L-0.155 0.21 L-0.25 -0.08 Z" />
                <path d="M0 -0.82 L0.24 -0.7 L0.17 -0.52 L-0.17 -0.52 L-0.24 -0.7 Z" />
                <path d="M0.78 -0.27 L0.82 0.05 L0.6 0.12 L0.5 -0.15 L0.62 -0.35 Z" />
                <path d="M-0.78 -0.27 L-0.82 0.05 L-0.6 0.12 L-0.5 -0.15 L-0.62 -0.35 Z" />
                <path d="M0.48 0.66 L0.22 0.8 L0.12 0.56 L0.32 0.42 L0.52 0.48 Z" />
                <path d="M-0.48 0.66 L-0.22 0.8 L-0.12 0.56 L-0.32 0.42 L-0.52 0.48 Z" />
              </g></g>
              <g stroke="var(--board-shorts)" strokeWidth={0.035} opacity={0.6} fill="none">
                <path d="M0 -0.26 L0 -0.52 M0.25 -0.08 L0.5 -0.15 M-0.25 -0.08 L-0.5 -0.15 M0.155 0.21 L0.32 0.42 M-0.155 0.21 L-0.32 0.42" />
              </g>
              <circle r={0.8} fill="none" stroke="var(--board-shadow)" strokeWidth={0.07} />
              <ellipse cx={-0.28} cy={-0.36} rx={0.22} ry={0.13} fill="var(--board-ink)" opacity={0.7} transform="rotate(-30 -0.28 -0.36)" />
            </g>
            {inNet && (
              <g transform={`translate(0 ${-lift * 2})`} pointerEvents="none">
                <circle r={1.3} fill="var(--board-shadow)" opacity={0.35} />
                <circle r={1.45} fill="url(#net-front)" />
              </g>
            )}
          </g>
        )}
        {item.kind === "cone" && <ConeShape color={ec} tall={tall} />}
        {item.kind === "pole" && (tall ? (
          <g>
            <ellipse cx={0.9} cy={0.25} rx={1.4} ry={0.35} fill="var(--board-shadow)" opacity={0.7} />
            <ellipse cx={0} cy={0} rx={0.7} ry={0.25} fill="var(--board-shorts)" />
            <rect x={-0.17} y={-4.2} width={0.34} height={4.2} rx={0.12} fill={ec} />
            <rect x={-0.17} y={-4.2} width={0.34} height={4.2} rx={0.12} fill="url(#eq-shade-h)" />
            {[-1.2, -2.6].map((y) => <rect key={y} x={-0.17} y={y} width={0.34} height={0.4} fill="#ffffff" opacity={0.85} />)}
            <circle cx={0} cy={-4.25} r={0.2} fill="#ffffff" />
          </g>
        ) : (
          <g>
            <ellipse cx={0.2} cy={0.25} rx={0.75} ry={0.55} fill="var(--board-shadow)" opacity={0.8} />
            <circle r={0.62} fill="var(--board-shorts)" />
            <circle r={0.42} fill={ec} />
            <circle r={0.42} fill="url(#eq-shade-r)" />
            <circle r={0.12} fill="#ffffff" opacity={0.9} />
          </g>
        ))}
        {item.kind === "mannequin" && (
          <g>
            <ellipse cx={0.6} cy={0.4} rx={1.5} ry={0.45} fill="var(--board-shadow)" opacity={0.8} />
            <rect x={-0.9} y={0} width={1.8} height={0.35} rx={0.1} fill="var(--board-shorts)" />
            <path d="M-0.7 0 L-0.85 -3.2 Q0 -3.65 0.85 -3.2 L0.7 0 Z" fill={ec} />
            <path d="M-0.7 0 L-0.85 -3.2 Q0 -3.65 0.85 -3.2 L0.7 0 Z" fill="url(#eq-shade-h)" />
            <circle cx={0} cy={-3.9} r={0.55} fill={ec} />
            <circle cx={0} cy={-3.9} r={0.55} fill="url(#eq-shade-r)" />
            <line x1={-0.78} y1={-1.6} x2={0.78} y2={-1.6} stroke="#ffffff" strokeWidth={0.14} opacity={0.6} />
          </g>
        )}
        {item.kind === "hurdle" && (
          <g>
            <line x1={-1.2} y1={0.55} x2={1.9} y2={0.55} stroke="var(--board-shadow)" strokeWidth={0.45} strokeLinecap="round" opacity={0.75} />
            {[-1.5, 1.5].map((x) => (
              <g key={x}>
                <rect x={x - 0.12} y={-1.15} width={0.24} height={1.15} rx={0.08} fill={ec} />
                <rect x={x - 0.12} y={-1.15} width={0.24} height={1.15} rx={0.08} fill="url(#eq-shade-h)" />
                <ellipse cx={x} cy={0} rx={0.35} ry={0.12} fill="var(--board-shorts)" />
              </g>
            ))}
            <rect x={-1.65} y={-1.35} width={3.3} height={0.38} rx={0.12} fill={ec} />
            <rect x={-1.65} y={-1.35} width={3.3} height={0.38} rx={0.12} fill="url(#eq-shade-v)" />
          </g>
        )}
        {item.kind === "goal" && <GoalFrame w={5} d={1.8} />}
        {item.kind === "bigGoal" && <GoalFrame w={7.32} d={2.2} />}
        {item.kind === "text" && <TextItem item={item} reveal={reveal} photos={photos} />}
      </g>
    </g>
  );
}

/** Free-standing goal: mouth on y=0, net depth behind (negative y), with stanchions and post shading. */
function GoalFrame({ w, d }: { w: number; d: number }) {
  const h = w / 2, back = -d, off = d * 0.3;
  return (
    <g>
      <path d={`M${-h} 0.25 L${h} 0.25 L${h + off} ${back + 0.4} L${-h + off} ${back + 0.4} Z`} fill="var(--board-shadow)" opacity={0.45} />
      <path d={`M${-h} 0 L${-h} ${back} L${h} ${back} L${h} 0 Z`} fill="var(--board-shadow)" opacity={0.25} />
      <path d={`M${-h} 0 L${-h} ${back} L${h} ${back} L${h} 0 Z`} fill="url(#net)" />
      <g stroke="#ffffff" fill="none" strokeLinecap="round" opacity={0.7} strokeWidth={0.1}>
        <path d={`M${-h} 0 L${-h + 0.3} ${back} M${h} 0 L${h - 0.3} ${back} M${-h + 0.3} ${back} L${h - 0.3} ${back}`} />
      </g>
      <line x1={-h} y1={0} x2={h} y2={0} stroke="var(--board-shadow)" strokeWidth={0.42} strokeLinecap="round" opacity={0.6} />
      <line x1={-h} y1={0} x2={h} y2={0} stroke="#ffffff" strokeWidth={0.3} strokeLinecap="round" />
      <line x1={-h} y1={-0.06} x2={h} y2={-0.06} stroke="var(--board-shadow)" strokeWidth={0.08} opacity={0.35} />
      {[-h, h].map((x) => <circle key={x} cx={x} cy={0} r={0.24} fill="#ffffff" stroke="var(--board-shadow)" strokeWidth={0.06} />)}
    </g>
  );
}

/** Pitch goal behind each goal line: posts on the line, net depth outside the pitch. */
function PitchGoal({ side }: { side: "left" | "right" }) {
  const top = 30.34, bot = 37.66, line = side === "left" ? 0 : PITCH_W, s = side === "left" ? -1 : 1, d = 2.2;
  const bx = line + s * d;
  return (
    <g>
      <rect x={Math.min(line, bx)} y={top} width={d} height={bot - top} fill="var(--board-shadow)" opacity={0.3} />
      <rect x={Math.min(line, bx)} y={top} width={d} height={bot - top} fill="url(#net)" />
      <path d={`M${line} ${top} L${bx} ${top + 0.35} L${bx} ${bot - 0.35} L${line} ${bot}`} fill="none" stroke="#ffffff" strokeWidth={0.1} opacity={0.7} />
      <rect x={Math.min(line, bx) + s * 0.5} y={top + 0.5} width={d} height={bot - top} fill="#000000" opacity={0.22} />
      <line x1={line} y1={top} x2={line} y2={bot} stroke="var(--board-shadow)" strokeWidth={0.42} strokeLinecap="round" opacity={0.5} transform={`translate(${s * 0.18} 0.22)`} />
      <line x1={line} y1={top} x2={line} y2={bot} stroke="#ffffff" strokeWidth={0.32} strokeLinecap="round" />
      {[top, bot].map((y) => <circle key={y} cx={line} cy={y} r={0.24} fill="#ffffff" stroke="var(--board-shadow)" strokeWidth={0.06} />)}
    </g>
  );
}

export const BoardDefs = () => (
  <defs>
    <linearGradient id="spot-beam" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#ffffff" stopOpacity={0.5} />
      <stop offset="60%" stopColor="#ffffff" stopOpacity={0.22} />
      <stop offset="100%" stopColor="#ffffff" stopOpacity={0.35} />
    </linearGradient>
    <linearGradient id="spot-core" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#ffffff" stopOpacity={0.6} />
      <stop offset="100%" stopColor="#ffffff" stopOpacity={0.15} />
    </linearGradient>
    <filter id="spot-soft" x="-50%" y="-10%" width="200%" height="120%"><feGaussianBlur stdDeviation={0.35} /></filter>
    <radialGradient id="spot-pool" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#ffffff" stopOpacity={0.75} />
      <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
    </radialGradient>
    {(["home", "away", "gk"] as const).map((t) => (
      <radialGradient key={t} id={`g-${t}`} cx="35%" cy="30%" r="75%">
        <stop offset="0%" stopColor={teamHi(t)} />
        <stop offset="55%" stopColor={teamFill(t)} />
        <stop offset="100%" stopColor="var(--board-shorts)" />
      </radialGradient>
    ))}
    {(["home", "away", "gk"] as const).map((t) => (
      <linearGradient key={`kit-${t}`} id={`kit-${t}`} x1="0" y1="0" x2="1" y2="0.85">
        <stop offset="0%" stopColor={teamHi(t)} />
        <stop offset="34%" stopColor={teamFill(t)} />
        <stop offset="72%" stopColor={teamFill(t)} />
        <stop offset="100%" stopColor="var(--board-shorts)" />
      </linearGradient>
    ))}
    <linearGradient id="kit-fabric" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="var(--board-shadow)" stopOpacity={0.78} />
      <stop offset="18%" stopColor="var(--board-ink)" stopOpacity={0.1} />
      <stop offset="40%" stopColor="var(--board-ink)" stopOpacity={0.24} />
      <stop offset="62%" stopColor="var(--board-ink)" stopOpacity={0.03} />
      <stop offset="82%" stopColor="var(--board-shadow)" stopOpacity={0.2} />
      <stop offset="100%" stopColor="var(--board-shadow)" stopOpacity={0.8} />
    </linearGradient>
    <linearGradient id="kit-sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="var(--board-ink)" stopOpacity={0.4} />
      <stop offset="45%" stopColor="var(--board-ink)" stopOpacity={0.1} />
      <stop offset="100%" stopColor="var(--board-ink)" stopOpacity={0} />
    </linearGradient>
    <linearGradient id="token-metal" x1="0" y1="0" x2="0.85" y2="1">
      <stop offset="0%" stopColor="var(--board-ink)" />
      <stop offset="22%" stopColor="var(--board-ink)" stopOpacity={0.55} />
      <stop offset="48%" stopColor="var(--board-shadow)" stopOpacity={0.9} />
      <stop offset="72%" stopColor="var(--board-ink)" stopOpacity={0.72} />
      <stop offset="100%" stopColor="var(--board-shadow)" />
    </linearGradient>
    <radialGradient id="token-glass" cx="32%" cy="22%" r="78%">
      <stop offset="0%" stopColor="var(--board-ink)" stopOpacity={0.58} />
      <stop offset="30%" stopColor="var(--board-ink)" stopOpacity={0.13} />
      <stop offset="66%" stopColor="var(--board-ink)" stopOpacity={0} />
      <stop offset="100%" stopColor="var(--board-shadow)" stopOpacity={0.52} />
    </radialGradient>
    <pattern id="hatch" width={1.4} height={1.4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1={0} y1={0} x2={0} y2={1.4} stroke="var(--board-spot)" strokeWidth={0.35} opacity={0.7} />
    </pattern>
    <linearGradient id="eq-shade-h" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#000000" stopOpacity={0.4} />
      <stop offset="38%" stopColor="#ffffff" stopOpacity={0.35} />
      <stop offset="55%" stopColor="#ffffff" stopOpacity={0.05} />
      <stop offset="100%" stopColor="#000000" stopOpacity={0.5} />
    </linearGradient>
    <linearGradient id="eq-shade-v" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#ffffff" stopOpacity={0.45} />
      <stop offset="100%" stopColor="#000000" stopOpacity={0.4} />
    </linearGradient>
    <radialGradient id="eq-shade-r" cx="35%" cy="30%" r="80%">
      <stop offset="0%" stopColor="#ffffff" stopOpacity={0.55} />
      <stop offset="50%" stopColor="#ffffff" stopOpacity={0} />
      <stop offset="100%" stopColor="#000000" stopOpacity={0.45} />
    </radialGradient>
    <pattern id="net-front" width={0.42} height={0.42} patternUnits="userSpaceOnUse">
      <path d="M0 0 L0.42 0.42 M0.42 0 L0 0.42" stroke="#ffffff" strokeWidth={0.06} opacity={0.85} />
    </pattern>
    <pattern id="net" width={0.5} height={0.5} patternUnits="userSpaceOnUse">
      <path d="M0 0 L0.5 0.5 M0.5 0 L0 0.5" stroke="var(--board-ink)" strokeWidth={0.05} opacity={0.8} />
    </pattern>
  </defs>
);

export const BoardSvg = forwardRef<SVGSVGElement, React.SVGProps<SVGSVGElement>>(function BoardSvg(props, ref) {
  return <svg ref={ref} {...props} />;
});

/** Cinematic spotlight: darkens the whole pitch except soft-edged pools of light (no hard border). */
export function SpotlightLayer({ lights, reveal = 1 }: { lights: BoardArrow[]; reveal?: number }) {
  if (!lights.length) return null;
  const dim = Math.max(...lights.map((l) => l.dim ?? 0.6)) * reveal;
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id="light-hole">
          <stop offset="0" stopColor="#000" stopOpacity={1} />
          <stop offset="0.4" stopColor="#000" stopOpacity={0.97} />
          <stop offset="0.7" stopColor="#000" stopOpacity={0.55} />
          <stop offset="1" stopColor="#000" stopOpacity={0} />
        </radialGradient>
        <mask id="light-mask" maskUnits="userSpaceOnUse" x={-40} y={-40} width={190} height={150}>
          <rect x={-40} y={-40} width={190} height={150} fill="#fff" />
          {lights.map((l) => { const r = lightRadius(l); return <circle key={l.id} cx={l.from.x} cy={l.from.y} r={r} fill="url(#light-hole)" />; })}
        </mask>
      </defs>
      <rect x={-40} y={-40} width={190} height={150} fill="#020407" opacity={dim} mask="url(#light-mask)" />
    </g>
  );
}
