// Pass map layer — renders individual passes provided by the caller.
import { toPitchX, toPitchY } from "./pitch-geometry";

export interface PassSegment {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  successful?: boolean;
  color?: string;
}

export interface PassMapLayerProps {
  passes: PassSegment[];
  successColor?: string;
  failureColor?: string;
  strokeWidth?: number;
  opacity?: number;
}

export function PassMapLayer({
  passes,
  successColor = "hsl(var(--primary))",
  failureColor = "hsl(var(--destructive))",
  strokeWidth = 0.4,
  opacity = 0.9,
}: PassMapLayerProps) {
  return (
    <g pointerEvents="none">
      {passes.map((p) => {
        const x1 = toPitchX(p.from.x);
        const y1 = toPitchY(p.from.y);
        const x2 = toPitchX(p.to.x);
        const y2 = toPitchY(p.to.y);
        const stroke =
          p.color ?? (p.successful === false ? failureColor : successColor);
        return (
          <g key={p.id}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={stroke}
              strokeWidth={strokeWidth}
              opacity={opacity}
              strokeLinecap="round"
            />
            <circle cx={x2} cy={y2} r={strokeWidth * 1.4} fill={stroke} opacity={opacity} />
          </g>
        );
      })}
    </g>
  );
}
