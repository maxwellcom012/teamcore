// Reusable SVG football pitch. Renders markings only.
// Layers are supplied as children and share the same viewBox
// (0 0 105 68, meters). No data, no calculations.
import type { ReactNode } from "react";
import { PITCH_HEIGHT, PITCH_WIDTH } from "./pitch-geometry";

export interface FootballPitchProps {
  children?: ReactNode;
  className?: string;
  lineColor?: string;
  fillColor?: string;
  ariaLabel?: string;
}

export function FootballPitch({
  children,
  className,
  lineColor = "hsl(var(--border))",
  fillColor = "transparent",
  ariaLabel = "Football pitch",
}: FootballPitchProps) {
  const w = PITCH_WIDTH;
  const h = PITCH_HEIGHT;
  const cx = w / 2;
  const cy = h / 2;

  // Penalty & goal areas
  const penX = 16.5;
  const penY = (h - 40.3) / 2;
  const penH = 40.3;
  const goalX = 5.5;
  const goalY = (h - 18.32) / 2;
  const goalH = 18.32;
  const spotOffset = 11;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={ariaLabel}
      className={"w-full h-auto " + (className ?? "")}
    >
      <rect
        x={0}
        y={0}
        width={w}
        height={h}
        fill={fillColor}
        stroke={lineColor}
        strokeWidth={0.3}
      />
      {/* Halfway line */}
      <line x1={cx} y1={0} x2={cx} y2={h} stroke={lineColor} strokeWidth={0.3} />
      {/* Center circle */}
      <circle cx={cx} cy={cy} r={9.15} fill="none" stroke={lineColor} strokeWidth={0.3} />
      <circle cx={cx} cy={cy} r={0.4} fill={lineColor} />
      {/* Left penalty area */}
      <rect
        x={0}
        y={penY}
        width={penX}
        height={penH}
        fill="none"
        stroke={lineColor}
        strokeWidth={0.3}
      />
      {/* Left goal area */}
      <rect
        x={0}
        y={goalY}
        width={goalX}
        height={goalH}
        fill="none"
        stroke={lineColor}
        strokeWidth={0.3}
      />
      {/* Left penalty spot */}
      <circle cx={spotOffset} cy={cy} r={0.4} fill={lineColor} />
      {/* Right penalty area */}
      <rect
        x={w - penX}
        y={penY}
        width={penX}
        height={penH}
        fill="none"
        stroke={lineColor}
        strokeWidth={0.3}
      />
      {/* Right goal area */}
      <rect
        x={w - goalX}
        y={goalY}
        width={goalX}
        height={goalH}
        fill="none"
        stroke={lineColor}
        strokeWidth={0.3}
      />
      {/* Right penalty spot */}
      <circle cx={w - spotOffset} cy={cy} r={0.4} fill={lineColor} />
      {children}
    </svg>
  );
}
