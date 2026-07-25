// Player position layer — renders player markers provided by the caller.
import { toPitchX, toPitchY } from "./pitch-geometry";

export interface PlayerMarker {
  id: string;
  x: number; // [0, 1]
  y: number; // [0, 1]
  label?: string; // e.g. shirt number
  name?: string;
  color?: string;
  size?: number;
}

export interface PlayerPositionLayerProps {
  players: PlayerMarker[];
  color?: string;
  labelColor?: string;
  defaultSize?: number;
  showNames?: boolean;
}

export function PlayerPositionLayer({
  players,
  color = "hsl(var(--primary))",
  labelColor = "hsl(var(--primary-foreground))",
  defaultSize = 1.8,
  showNames = false,
}: PlayerPositionLayerProps) {
  return (
    <g pointerEvents="none">
      {players.map((p) => {
        const cx = toPitchX(p.x);
        const cy = toPitchY(p.y);
        const r = p.size ?? defaultSize;
        return (
          <g key={p.id}>
            <circle cx={cx} cy={cy} r={r} fill={p.color ?? color} />
            {p.label ? (
              <text
                x={cx}
                y={cy}
                fill={labelColor}
                fontSize={r * 0.95}
                textAnchor="middle"
                dominantBaseline="central"
                fontWeight={700}
              >
                {p.label}
              </text>
            ) : null}
            {showNames && p.name ? (
              <text
                x={cx}
                y={cy + r + 1.5}
                fill="hsl(var(--foreground))"
                fontSize={1.6}
                textAnchor="middle"
                dominantBaseline="hanging"
              >
                {p.name}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
