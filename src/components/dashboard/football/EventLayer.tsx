// Generic event layer — renders arbitrary point events provided by the caller.
import type { ReactNode } from "react";
import { toPitchX, toPitchY } from "./pitch-geometry";

export interface PitchEvent {
  id: string;
  x: number; // [0, 1]
  y: number; // [0, 1]
  color?: string;
  size?: number;
  label?: string;
  shape?: "circle" | "square" | "triangle";
}

export interface EventLayerProps {
  events: PitchEvent[];
  color?: string;
  defaultSize?: number;
  labelColor?: string;
}

function Marker({
  event,
  fallbackColor,
  fallbackSize,
  labelColor,
}: {
  event: PitchEvent;
  fallbackColor: string;
  fallbackSize: number;
  labelColor: string;
}): ReactNode {
  const cx = toPitchX(event.x);
  const cy = toPitchY(event.y);
  const size = event.size ?? fallbackSize;
  const color = event.color ?? fallbackColor;
  const shape = event.shape ?? "circle";
  let marker: ReactNode;
  if (shape === "square") {
    marker = (
      <rect
        x={cx - size}
        y={cy - size}
        width={size * 2}
        height={size * 2}
        fill={color}
      />
    );
  } else if (shape === "triangle") {
    const p = `${cx},${cy - size} ${cx - size},${cy + size} ${cx + size},${cy + size}`;
    marker = <polygon points={p} fill={color} />;
  } else {
    marker = <circle cx={cx} cy={cy} r={size} fill={color} />;
  }
  return (
    <g>
      {marker}
      {event.label ? (
        <text
          x={cx}
          y={cy}
          fill={labelColor}
          fontSize={size * 0.9}
          textAnchor="middle"
          dominantBaseline="central"
          fontWeight={600}
        >
          {event.label}
        </text>
      ) : null}
    </g>
  );
}

export function EventLayer({
  events,
  color = "hsl(var(--primary))",
  defaultSize = 0.9,
  labelColor = "hsl(var(--primary-foreground))",
}: EventLayerProps) {
  return (
    <g pointerEvents="none">
      {events.map((e) => (
        <Marker
          key={e.id}
          event={e}
          fallbackColor={color}
          fallbackSize={defaultSize}
          labelColor={labelColor}
        />
      ))}
    </g>
  );
}
