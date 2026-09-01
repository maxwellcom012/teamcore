// Professional pitch backdrop for density visualizations.
// Pure presentation: real FIFA proportions (105 × 68 m), restrained markings so
// a heatmap can sit underneath without hiding pitch structure.

import type { ReactNode } from "react";

export const PRO_PITCH_W = 105;
export const PRO_PITCH_H = 68;

export function ProPitch({
  children,
  overlay,
  className,
  lineColor = "var(--border)",
  fillColor = "transparent",
  ariaLabel = "Football pitch",
  strokeWidth = 0.22,
}: {
  /** Drawn below the markings (heatmap, density image). */
  children?: ReactNode;
  /** Drawn above the markings (markers, hover cursor). */
  overlay?: ReactNode;
  className?: string;
  lineColor?: string;
  fillColor?: string;
  ariaLabel?: string;
  strokeWidth?: number;
}) {
  const w = PRO_PITCH_W;
  const h = PRO_PITCH_H;
  const cx = w / 2;
  const cy = h / 2;
  const penX = 16.5;
  const penY = (h - 40.32) / 2;
  const penH = 40.32;
  const goalX = 5.5;
  const goalY = (h - 18.32) / 2;
  const goalH = 18.32;
  const spot = 11;
  const line = { stroke: lineColor, strokeWidth, fill: "none" } as const;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={ariaLabel}
      className={"h-auto w-full " + (className ?? "")}
    >
      <rect x={0} y={0} width={w} height={h} fill={fillColor} />
      {children}
      <g opacity={0.75}>
        <rect x={0} y={0} width={w} height={h} {...line} />
        <line x1={cx} y1={0} x2={cx} y2={h} {...line} />
        <circle cx={cx} cy={cy} r={9.15} {...line} />
        <circle cx={cx} cy={cy} r={0.35} fill={lineColor} />
        {/* Penalty + goal areas */}
        <rect x={0} y={penY} width={penX} height={penH} {...line} />
        <rect x={0} y={goalY} width={goalX} height={goalH} {...line} />
        <rect x={w - penX} y={penY} width={penX} height={penH} {...line} />
        <rect x={w - goalX} y={goalY} width={goalX} height={goalH} {...line} />
        <circle cx={spot} cy={cy} r={0.35} fill={lineColor} />
        <circle cx={w - spot} cy={cy} r={0.35} fill={lineColor} />
        {/* Penalty arcs */}
        <path d={`M ${penX} ${cy - 7.31} A 9.15 9.15 0 0 1 ${penX} ${cy + 7.31}`} {...line} />
        <path
          d={`M ${w - penX} ${cy - 7.31} A 9.15 9.15 0 0 0 ${w - penX} ${cy + 7.31}`}
          {...line}
        />
        {/* Corner arcs */}
        <path d={`M 0 1 A 1 1 0 0 0 1 0`} {...line} />
        <path d={`M ${w - 1} 0 A 1 1 0 0 0 ${w} 1`} {...line} />
        <path d={`M 0 ${h - 1} A 1 1 0 0 1 1 ${h}`} {...line} />
        <path d={`M ${w} ${h - 1} A 1 1 0 0 1 ${w - 1} ${h}`} {...line} />
        {/* Goals */}
        <line x1={-0.5} y1={goalY + 3.66} x2={-0.5} y2={goalY + goalH - 3.66} {...line} />
        <line x1={w + 0.5} y1={goalY + 3.66} x2={w + 0.5} y2={goalY + goalH - 3.66} {...line} />
      </g>
      {overlay}
    </svg>
  );
}
