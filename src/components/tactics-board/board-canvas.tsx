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
  type PitchMode,
  type PlayerStyle,
  type Pt,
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
  return (
    <g>
      <rect x={-30} y={-30} width={PITCH_W + 60} height={PITCH_H + 60} fill="var(--board-night-b)" />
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
        <rect x={-1.6} y={30.34} width={1.6} height={7.32} />
        <rect x={PITCH_W} y={30.34} width={1.6} height={7.32} />
        {/* tactical channels (half-spaces) */}
        <g strokeDasharray="1 1.2" opacity={0.35}>
          {[13.84, 24.84, 43.16, 54.16].map((y) => <line key={y} x1={0} y1={y} x2={PITCH_W} y2={y} />)}
        </g>
      </g>
      <circle cx={PITCH_W / 2} cy={PITCH_H / 2} r={0.35} fill="var(--board-line)" />
    </g>
  );
}

export function ArrowShape({ a, selected, onPointerDown }: { a: BoardArrow; selected?: boolean; onPointerDown?: (e: React.PointerEvent) => void }) {
  const c = controlPoint(a.from, a.to, a.bend);
  const end = a.to;
  const pre = bezier(a.from, c, a.to, 0.94);
  const ang = Math.atan2(end.y - pre.y, end.x - pre.x);
  const color = a.kind === "pass" ? "var(--board-pass)" : a.kind === "run" ? "var(--board-run)" : "var(--board-line)";
  const head = 1.4;
  const p1 = { x: end.x - head * Math.cos(ang - 0.45), y: end.y - head * Math.sin(ang - 0.45) };
  const p2 = { x: end.x - head * Math.cos(ang + 0.45), y: end.y - head * Math.sin(ang + 0.45) };
  const mid = bezier(a.from, c, a.to, 0.5);
  return (
    <g onPointerDown={onPointerDown} style={{ cursor: onPointerDown ? "pointer" : undefined }}>
      <path d={`M${a.from.x} ${a.from.y} Q${c.x} ${c.y} ${end.x} ${end.y}`} fill="none" stroke="transparent" strokeWidth={3} />
      <path
        d={`M${a.from.x} ${a.from.y} Q${c.x} ${c.y} ${pre.x} ${pre.y}`}
        fill="none"
        stroke={color}
        strokeWidth={selected ? 0.6 : 0.42}
        strokeDasharray={a.kind === "run" ? "1.1 0.9" : undefined}
        strokeLinecap="round"
        opacity={0.95}
      />
      {a.kind !== "line" && <path d={`M${end.x} ${end.y} L${p1.x} ${p1.y} L${p2.x} ${p2.y} Z`} fill={color} />}
      {a.label && (
        <text x={mid.x} y={mid.y - 1.4} textAnchor="middle" fontSize={1.9} fontWeight={800} fill="var(--board-ink)" letterSpacing={0.15} style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.3}>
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

export function ItemShape({ item, p, style, lift = 0, trail, selected }: { item: BoardItem; p: Pt; style: PlayerStyle; lift?: number; trail?: Pt[]; selected?: boolean }) {
  return (
    <g>
      {item.kind === "ball" && trail && trail.length > 1 && (
        <polyline points={trail.map((t) => `${t.x},${t.y - lift * 2}`).join(" ")} fill="none" stroke="var(--board-ink)" strokeWidth={0.7} strokeLinecap="round" opacity={0.35} />
      )}
      <g transform={`translate(${p.x} ${p.y})`}>
        {item.spotlight && (
          <g>
            <ellipse cx={0} cy={1.2} rx={3.4} ry={1.3} fill="var(--board-spot)" opacity={0.35} />
            <ellipse cx={0} cy={1.2} rx={3.4} ry={1.3} fill="none" stroke="var(--board-spot)" strokeWidth={0.3} />
          </g>
        )}
        {selected && <circle r={3} fill="none" stroke="var(--board-pass)" strokeWidth={0.25} strokeDasharray="0.6 0.4" />}
        {item.kind === "player" && <g transform="scale(1.35)">{style === "kit" ? <Kit item={item} /> : <Token item={item} />}</g>}
        {item.kind === "player" && item.label && (
          <text y={-2.6} textAnchor="middle" fontSize={1.3} fontWeight={700} fill="var(--board-ink)" style={{ paintOrder: "stroke" }} stroke="var(--board-shadow)" strokeWidth={0.25}>
            {item.label.toUpperCase()}
          </text>
        )}
        {item.kind === "ball" && (
          <g>
            <ellipse cx={0.4 + lift * 1.5} cy={0.7 + lift * 1.2} rx={0.75 - lift * 0.2} ry={0.3} fill="var(--board-shadow)" />
            <g transform={`translate(0 ${-lift * 2}) scale(${1 + lift * 0.35})`}>
              <circle r={0.75} fill="var(--board-ink)" stroke="var(--board-shadow)" strokeWidth={0.1} />
              <path d="M0 -0.3 L0.29 -0.09 L0.18 0.25 L-0.18 0.25 L-0.29 -0.09 Z" fill="var(--board-shorts)" />
              <circle cx={-0.22} cy={-0.3} r={0.18} fill="var(--board-ink)" opacity={0.8} />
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
    {(["home", "away", "gk"] as const).map((t) => (
      <radialGradient key={t} id={`g-${t}`} cx="35%" cy="30%" r="75%">
        <stop offset="0%" stopColor={teamHi(t)} />
        <stop offset="55%" stopColor={teamFill(t)} />
        <stop offset="100%" stopColor="var(--board-shorts)" />
      </radialGradient>
    ))}
    <pattern id="net" width={0.5} height={0.5} patternUnits="userSpaceOnUse">
      <path d="M0 0 L0.5 0.5 M0.5 0 L0 0.5" stroke="var(--board-ink)" strokeWidth={0.05} opacity={0.8} />
    </pattern>
  </defs>
);

export const BoardSvg = forwardRef<SVGSVGElement, React.SVGProps<SVGSVGElement>>(function BoardSvg(props, ref) {
  return <svg ref={ref} {...props} />;
});
