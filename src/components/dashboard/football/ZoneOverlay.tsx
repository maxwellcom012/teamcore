// Zone overlay — renders pre-defined rectangular zones supplied by the caller.
import { toPitchX, toPitchY } from "./pitch-geometry";

export interface PitchZone {
  id: string;
  x: number; // [0, 1] top-left
  y: number; // [0, 1] top-left
  width: number; // [0, 1]
  height: number; // [0, 1]
  color?: string;
  opacity?: number;
  label?: string;
}

export interface ZoneOverlayProps {
  zones: PitchZone[];
  color?: string;
  opacity?: number;
  labelColor?: string;
}

export function ZoneOverlay({
  zones,
  color = "hsl(var(--primary))",
  opacity = 0.2,
  labelColor = "hsl(var(--foreground))",
}: ZoneOverlayProps) {
  return (
    <g pointerEvents="none">
      {zones.map((z) => {
        const x = toPitchX(z.x);
        const y = toPitchY(z.y);
        const w = toPitchX(z.width);
        const h = toPitchY(z.height);
        return (
          <g key={z.id}>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              fill={z.color ?? color}
              opacity={z.opacity ?? opacity}
              stroke={z.color ?? color}
              strokeWidth={0.2}
            />
            {z.label ? (
              <text
                x={x + w / 2}
                y={y + h / 2}
                fill={labelColor}
                fontSize={1.8}
                textAnchor="middle"
                dominantBaseline="central"
                fontWeight={600}
              >
                {z.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
