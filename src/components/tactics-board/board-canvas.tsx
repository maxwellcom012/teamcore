// Presentation-only SVG tactics board: grass, markings, kits/tokens,
// equipment, curved arrows, ball trail. All geometry from model.ts.
import { forwardRef } from "react";
import {
  bezier,
  controlPoint,
  PITCH_H,
  PITCH_W,
  type BoardArrow,
  type BoardItem,
  type FormationMarkingStyle,
  type LabelMode,
  type PitchMode,
  type PlayerStyle,
  type Pt,
  wavyPoints,
} from "@/lib/tactics-board/model";

const teamFill = (t?: string) => (t === "away" ? "var(--board-away)" : t === "gk" ? "var(--board-gk)" : "var(--board-home)");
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
        <rect x={20} y={8} width={65} height={52} fill="none" stroke="var(--board-line)" strokeWidth={0.35} />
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
      {Array.from({ length: bands }, (_, i) => (
        <rect key={i} x={(PITCH_W / bands) * i} y={0} width={PITCH_W / bands + 0.05} height={PITCH_H} fill={i % 2 ? "var(--board-night-a)" : "var(--board-night-b)"} />
      ))}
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
        <rect x={-1.6} y={30.34} width={1.6} height={7.32} fill="url(#net)" />
        <rect x={PITCH_W} y={30.34} width={1.6} height={7.32} fill="url(#net)" />
        {/* tactical channels (half-spaces) */}
        <g strokeDasharray="1 1.2" opacity={0.35}>
          {[13.84, 24.84, 43.16, 54.16].map((y) => <line key={y} x1={0} y1={y} x2={PITCH_W} y2={y} />)}
        </g>
      </g>
      <circle cx={PITCH_W / 2} cy={PITCH_H / 2} r={0.35} fill="var(--board-line)" />
      </g>
      {half && (
        <rect x={PITCH_W / 2} y={0} width={PITCH_W / 2} height={PITCH_H} fill="none" stroke="var(--board-line)" strokeWidth={0.3} opacity={0.75} />
      )}
    </g>
  );
}

export function ArrowShape(props: { a: BoardArrow; selected?: boolean; onPointerDown?: (e: React.PointerEvent) => void; rotated?: boolean }) {
  const { a, selected, onPointerDown, rotated } = props;
  if (a.kind === "zone") {
    const x = Math.min(a.from.x, a.to.x), y = Math.min(a.from.y, a.to.y);
    const w = Math.abs(a.to.x - a.from.x), h = Math.abs(a.to.y - a.from.y);
    const cx = x + w / 2, cy = y + h / 2;
    return (
      <g onPointerDown={onPointerDown} style={{ cursor: onPointerDown ? "pointer" : undefined }}>
        <rect x={x} y={y} width={w} height={h} rx={0.6} fill="url(#hatch)" stroke="var(--board-spot)" strokeWidth={selected ? 0.45 : 0.3} strokeDasharray="1 0.6" />
        <rect x={x} y={y} width={w} height={h} rx={0.6} fill="var(--board-spot)" opacity={0.12} />
        {a.label && (
          <text x={cx} y={cy} transform={rotated ? `rotate(90 ${cx} ${cy})` : undefined} textAnchor="middle" dominantBaseline="middle" fontSize={1.9} fontWeight={800} fill="var(--board-ink)" style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.3}>{a.label.toUpperCase()}</text>
        )}
      </g>
    );
  }
  if (a.kind === "measure") {
    const d = Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y);
    const ang = Math.atan2(a.to.y - a.from.y, a.to.x - a.from.x);
    const nx = -Math.sin(ang) * 0.8, ny = Math.cos(ang) * 0.8;
    const mx = (a.from.x + a.to.x) / 2, my = (a.from.y + a.to.y) / 2;
    return (
      <g onPointerDown={onPointerDown} style={{ cursor: onPointerDown ? "pointer" : undefined }}>
        <line x1={a.from.x} y1={a.from.y} x2={a.to.x} y2={a.to.y} stroke="transparent" strokeWidth={3} />
        <line x1={a.from.x} y1={a.from.y} x2={a.to.x} y2={a.to.y} stroke="var(--board-ink)" strokeWidth={selected ? 0.4 : 0.28} strokeDasharray="0.7 0.5" />
        {[a.from, a.to].map((p, i) => <line key={i} x1={p.x - nx} y1={p.y - ny} x2={p.x + nx} y2={p.y + ny} stroke="var(--board-ink)" strokeWidth={0.3} />)}
        <g transform={`translate(${mx} ${my})${rotated ? " rotate(90)" : ""}`}>
          <rect x={-4} y={-1.6} width={8} height={3.2} rx={1.6} fill="var(--board-shadow)" opacity={0.9} />
          <text textAnchor="middle" dominantBaseline="middle" fontSize={2} fontWeight={800} fill="var(--board-ink)">{d.toFixed(d < 10 ? 1 : 0)} M</text>
        </g>
      </g>
    );
  }
  const c = controlPoint(a.from, a.to, a.bend);
  const end = a.to;
  const pre = bezier(a.from, c, a.to, 0.94);
  const ang = Math.atan2(end.y - pre.y, end.x - pre.x);
  const color = a.kind === "pass" ? "var(--board-pass)" : a.kind === "run" || a.kind === "dribble" ? "var(--board-run)" : "var(--board-line)";
  const head = 1.4;
  const p1 = { x: end.x - head * Math.cos(ang - 0.45), y: end.y - head * Math.sin(ang - 0.45) };
  const p2 = { x: end.x - head * Math.cos(ang + 0.45), y: end.y - head * Math.sin(ang + 0.45) };
  const mid = bezier(a.from, c, a.to, 0.5);
  return (
    <g onPointerDown={onPointerDown} style={{ cursor: onPointerDown ? "pointer" : undefined }}>
      <path d={`M${a.from.x} ${a.from.y} Q${c.x} ${c.y} ${end.x} ${end.y}`} fill="none" stroke="transparent" strokeWidth={3} />
      {a.kind === "dribble" ? (
        <polyline
          points={wavyPoints(a.from, c, a.to).map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none"
          stroke={color}
          strokeWidth={selected ? 0.55 : 0.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
      <path
        d={`M${a.from.x} ${a.from.y} Q${c.x} ${c.y} ${pre.x} ${pre.y}`}
        fill="none"
        stroke={color}
        strokeWidth={selected ? 0.6 : 0.42}
        strokeDasharray={a.kind === "run" ? "1.1 0.9" : undefined}
        strokeLinecap="round"
        opacity={0.95}
      />
      )}
      {a.kind !== "line" && <path d={`M${end.x} ${end.y} L${p1.x} ${p1.y} L${p2.x} ${p2.y} Z`} fill={color} />}
      {a.label && (
        <text x={mid.x} y={mid.y - 1.4} transform={rotated ? `rotate(90 ${mid.x} ${mid.y})` : undefined} textAnchor="middle" fontSize={1.9} fontWeight={800} fill="var(--board-ink)" letterSpacing={0.15} style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.3}>
          {a.label.toUpperCase()}
        </text>
      )}
    </g>
  );
}

function Kit({ item }: { item: BoardItem }) {
  const fill = teamFill(item.team);
  return (
    <g>
      <ellipse cx={0.3} cy={2.3} rx={1.9} ry={0.6} fill="var(--board-shadow)" />
      <rect x={-1.05} y={0.75} width={2.1} height={1.3} rx={0.25} fill="var(--board-shorts)" />
      <path d="M-1.1 -1.6 L-2.3 -0.9 L-1.8 0.2 L-1.15 -0.1 L-1.15 1 L1.15 1 L1.15 -0.1 L1.8 0.2 L2.3 -0.9 L1.1 -1.6 Q0 -0.9 -1.1 -1.6 Z" fill={fill} stroke="var(--board-shadow)" strokeWidth={0.12} />
      <path d="M-1.1 -1.6 Q0 -0.9 1.1 -1.6" fill="none" stroke={teamHi(item.team)} strokeWidth={0.2} />
      <text y={0.55} textAnchor="middle" fontSize={1.25} fontWeight={800} fill="var(--board-ink)">{item.number ?? ""}</text>
    </g>
  );
}

function Token({ item }: { item: BoardItem }) {
  const gid = `g-${item.team ?? "home"}`;
  return (
    <g>
      <ellipse cx={0.25} cy={1.75} rx={1.9} ry={0.65} fill="var(--board-shadow)" />
      <circle r={1.85} fill="var(--board-ink)" />
      <circle r={1.6} fill={`url(#${gid})`} />
      <ellipse cx={-0.35} cy={-0.75} rx={1} ry={0.45} fill="var(--board-ink)" opacity={0.35} />
      <text y={0.6} textAnchor="middle" fontSize={1.55} fontWeight={800} fill="var(--board-ink)">{item.number ?? ""}</text>
    </g>
  );
}

export function FormationMarkingShape({ points, style, selected, onPointerDown }: { points: Pt[]; style: FormationMarkingStyle; selected?: boolean; onPointerDown?: (e: React.PointerEvent) => void }) {
  if (points.length < 2) return null;
  const value = points.map((p) => `${p.x},${p.y}`).join(" ");
  const filled = style === "filled" && points.length >= 3;
  const stroke = selected ? "var(--board-pass)" : "var(--board-spot)";
  return (
    <g onPointerDown={onPointerDown} style={{ cursor: onPointerDown ? "pointer" : undefined }}>
      {filled && <polygon points={value} fill="var(--board-spot)" opacity={0.16} />}
      {filled && <polygon points={value} fill="url(#hatch)" opacity={0.65} />}
      {filled ? (
        <polygon points={value} fill="transparent" stroke="transparent" strokeWidth={2.4} />
      ) : (
        <polyline points={value} fill="none" stroke="transparent" strokeWidth={2.4} />
      )}
      {filled ? (
        <polygon points={value} fill="none" stroke={stroke} strokeWidth={selected ? 0.5 : 0.34} strokeLinejoin="round" />
      ) : (
        <polyline points={value} fill="none" stroke={stroke} strokeWidth={selected ? 0.5 : 0.34} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </g>
  );
}

export function ItemShape({ item, p, style, lift = 0, trail, selected, spot, rotated, labelMode = "both", stand = false }: { item: BoardItem; p: Pt; style: PlayerStyle; lift?: number; trail?: Pt[]; selected?: boolean; spot?: boolean; rotated?: boolean; labelMode?: LabelMode; stand?: boolean }) {
  const showNum = labelMode === "both" || labelMode === "number";
  const showName = labelMode === "both" || labelMode === "name";
  const shown: BoardItem = item.kind === "player" && !showNum ? { ...item, number: undefined } : item;
  return (
    <g>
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
      <g transform={`translate(${p.x} ${p.y})${rotated ? " rotate(90)" : ""}${stand && item.kind !== "cone" && item.kind !== "text" ? " translate(0 1.5) scale(1 1.75) translate(0 -1.5)" : ""}`}>
        {spot && (
          <g>
            <circle r={3.6} fill="none" stroke="#ffffff" strokeWidth={0.25} opacity={0.8}>
              <animate attributeName="r" values="2.6;4.4;2.6" dur="1.6s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.9;0.1;0.9" dur="1.6s" repeatCount="indefinite" />
            </circle>
          </g>
        )}
        {spot && (
          <g pointerEvents="none">
            {/* ceiling spotlight: lamp above, widening soft cone, bright floor pool */}
            <polygon points="-0.9,-15 0.9,-15 4.2,1.2 -4.2,1.2" fill="url(#spot-beam)" filter="url(#spot-soft)" />
            <polygon points="-0.4,-15 0.4,-15 2.2,1.2 -2.2,1.2" fill="url(#spot-core)" />
            <ellipse cx={0} cy={-15} rx={1.1} ry={0.35} fill="#ffffff" opacity={0.95} filter="url(#spot-soft)" />
            <ellipse cx={0} cy={1.2} rx={4.6} ry={1.8} fill="url(#spot-pool)" />
            <ellipse cx={0} cy={1.2} rx={3.9} ry={1.5} fill="none" stroke="#ffffff" strokeWidth={0.15} opacity={0.6} />
          </g>
        )}
        {selected && <circle r={3} fill="none" stroke="var(--board-pass)" strokeWidth={0.25} strokeDasharray="0.6 0.4" />}
        {item.kind === "player" && <g transform="scale(1.35)">{style === "kit" ? <Kit item={shown} /> : <Token item={shown} />}</g>}
        {item.kind === "player" && showName && item.label && (
          <text y={-2.6} textAnchor="middle" fontSize={1.3} fontWeight={700} fill="var(--board-ink)" style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.25}>
            {item.label.toUpperCase()}
          </text>
        )}
        {item.kind === "ball" && (
          <g>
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
              <g clipPath={`url(#ballclip-${item.id})`} fill="var(--board-shorts)" stroke="var(--board-shorts)" strokeWidth={0.04} strokeLinejoin="round">
                {/* centre pentagon */}
                <path d="M0 -0.26 L0.25 -0.08 L0.155 0.21 L-0.155 0.21 L-0.25 -0.08 Z" />
                {/* edge pentagons */}
                <path d="M0 -0.82 L0.24 -0.7 L0.17 -0.52 L-0.17 -0.52 L-0.24 -0.7 Z" />
                <path d="M0.78 -0.27 L0.82 0.05 L0.6 0.12 L0.5 -0.15 L0.62 -0.35 Z" />
                <path d="M-0.78 -0.27 L-0.82 0.05 L-0.6 0.12 L-0.5 -0.15 L-0.62 -0.35 Z" />
                <path d="M0.48 0.66 L0.22 0.8 L0.12 0.56 L0.32 0.42 L0.52 0.48 Z" />
                <path d="M-0.48 0.66 L-0.22 0.8 L-0.12 0.56 L-0.32 0.42 L-0.52 0.48 Z" />
              </g>
              <g stroke="var(--board-shorts)" strokeWidth={0.035} opacity={0.6} fill="none">
                <path d="M0 -0.26 L0 -0.52 M0.25 -0.08 L0.5 -0.15 M-0.25 -0.08 L-0.5 -0.15 M0.155 0.21 L0.32 0.42 M-0.155 0.21 L-0.32 0.42" />
              </g>
              <circle r={0.8} fill="none" stroke="var(--board-shadow)" strokeWidth={0.07} />
              <ellipse cx={-0.28} cy={-0.36} rx={0.22} ry={0.13} fill="var(--board-ink)" opacity={0.7} transform="rotate(-30 -0.28 -0.36)" />
            </g>
          </g>
        )}
        {item.kind === "cone" && (
          <g>
            <circle r={0.75} fill="none" stroke={item.color === "b" ? "var(--board-cone-2)" : "var(--board-cone)"} strokeWidth={0.45} />
            <circle r={0.2} fill={item.color === "b" ? "var(--board-cone-2)" : "var(--board-cone)"} />
          </g>
        )}
        {item.kind === "pole" && (
          <g>
            <line x1={0.15} y1={0} x2={1.3} y2={0.6} stroke="var(--board-shadow)" strokeWidth={0.35} />
            <rect x={-0.15} y={-3.6} width={0.3} height={3.6} fill="var(--board-pole)" />
            <rect x={-0.15} y={-3.9} width={0.3} height={0.5} fill="var(--board-shorts)" />
          </g>
        )}
        {item.kind === "mannequin" && (
          <g>
            <ellipse cx={0.5} cy={0.4} rx={1.4} ry={0.45} fill="var(--board-shadow)" />
            <rect x={-0.9} y={0} width={1.8} height={0.35} rx={0.1} fill="var(--board-shorts)" />
            <path d="M-0.7 0 L-0.8 -3.2 Q0 -3.6 0.8 -3.2 L0.7 0 Z" fill="var(--board-cone)" stroke="var(--board-shadow)" strokeWidth={0.1} />
            <circle cx={0} cy={-3.85} r={0.55} fill="var(--board-cone)" stroke="var(--board-shadow)" strokeWidth={0.1} />
            <line x1={-0.75} y1={-1.6} x2={0.75} y2={-1.6} stroke="var(--board-ink)" strokeWidth={0.12} opacity={0.6} />
          </g>
        )}
        {item.kind === "hurdle" && (
          <g>
            <line x1={-1.4} y1={0.5} x2={1.6} y2={0.5} stroke="var(--board-shadow)" strokeWidth={0.4} />
            <line x1={-1.5} y1={0} x2={-1.5} y2={-1.1} stroke="var(--board-ink)" strokeWidth={0.18} />
            <line x1={1.5} y1={0} x2={1.5} y2={-1.1} stroke="var(--board-ink)" strokeWidth={0.18} />
            <rect x={-1.6} y={-1.25} width={3.2} height={0.35} rx={0.1} fill={item.color === "b" ? "var(--board-cone-2)" : "var(--board-cone)"} />
          </g>
        )}
        {item.kind === "goal" && (
          <g>
            <rect x={-2.6} y={-1.3} width={5.2} height={2} fill="var(--board-shadow)" opacity={0.5} />
            <rect x={-2.5} y={-1.6} width={5} height={1.8} fill="url(#net)" stroke="var(--board-ink)" strokeWidth={0.25} />
          </g>
        )}
        {item.kind === "text" && (
          <text textAnchor="middle" fontSize={2} fontWeight={800} fill="var(--board-pass)" letterSpacing={0.2} style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.3}>
            {(item.label || "TEXT").toUpperCase()}
          </text>
        )}
      </g>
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
    <pattern id="hatch" width={1.4} height={1.4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1={0} y1={0} x2={0} y2={1.4} stroke="var(--board-spot)" strokeWidth={0.35} opacity={0.7} />
    </pattern>
    <pattern id="net" width={0.5} height={0.5} patternUnits="userSpaceOnUse">
      <path d="M0 0 L0.5 0.5 M0.5 0 L0 0.5" stroke="var(--board-ink)" strokeWidth={0.05} opacity={0.8} />
    </pattern>
  </defs>
);

export const BoardSvg = forwardRef<SVGSVGElement, React.SVGProps<SVGSVGElement>>(function BoardSvg(props, ref) {
  return <svg ref={ref} {...props} />;
});
