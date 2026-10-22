import type { ReactNode } from "react";

// Presentation only: callers supply the canonical outcome, location and xG.
export const SHOT_TONE = {
  goal: "var(--shot-goal)",
  on_target: "var(--shot-on-target)",
  off_target: "var(--shot-off-target)",
  blocked: "var(--shot-blocked)",
  unknown: "var(--shot-unknown)",
};

export type ShotGlyphOutcome = keyof typeof SHOT_TONE;

export function ShotGlyph({
  x, y, radius, outcome, color = SHOT_TONE[outcome], label, upright = false,
}: {
  x: number;
  y: number;
  radius: number;
  outcome: ShotGlyphOutcome;
  color?: string;
  label?: ReactNode;
  upright?: boolean;
}) {
  const goal = outcome === "goal";
  const hollow = outcome === "off_target" || outcome === "unknown";
  const labeled = label != null;
  const r = radius;
  return (
    <g data-shot-outcome={outcome} transform={`translate(${x} ${y})${upright ? " rotate(90)" : ""}`}>
      {goal && <circle r={r * 1.45} fill={color} opacity={0.16} pointerEvents="none" />}
      {goal ? (
        <>
          <path d={`M 0 ${-r * 1.15} L ${r} ${-r * 0.57} L ${r} ${r * 0.57} L 0 ${r * 1.15} L ${-r} ${r * 0.57} L ${-r} ${-r * 0.57} Z`}
            fill={color} stroke="var(--shot-marker-ink)" strokeWidth={r * 0.1} strokeLinejoin="round" />
          <path d={`M 0 ${-r * 0.9} L ${r * 0.78} ${-r * 0.45} L ${r * 0.78} ${r * 0.45} L 0 ${r * 0.9} L ${-r * 0.78} ${r * 0.45} L ${-r * 0.78} ${-r * 0.45} Z`}
            fill="none" stroke="var(--shot-marker-ink)" strokeWidth={r * 0.05} opacity={0.4} pointerEvents="none" />
        </>
      ) : (
        <circle r={r} fill={labeled ? "var(--pitch-surface)" : hollow || outcome === "blocked" ? "none" : color}
          stroke={color} strokeWidth={r * 0.15}
          strokeDasharray={outcome === "blocked" ? `${r * 0.4} ${r * 0.25}` : undefined} />
      )}
      {outcome === "blocked" && !labeled && (
        <path d={`M ${-r * 0.5} ${-r * 0.5} L ${r * 0.5} ${r * 0.5} M ${r * 0.5} ${-r * 0.5} L ${-r * 0.5} ${r * 0.5}`}
          fill="none" stroke={color} strokeWidth={r * 0.18} strokeLinecap="round" />
      )}
      {labeled && <text textAnchor="middle" dominantBaseline="central" fontSize={r * 0.78}
        fontWeight={700} fill={goal ? "var(--shot-marker-ink)" : color} pointerEvents="none">{label}</text>}
    </g>
  );
}