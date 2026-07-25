// Shot map layer — renders shot markers provided by the caller.
import { toPitchX, toPitchY } from "./pitch-geometry";

export type ShotOutcome = "goal" | "on_target" | "off_target" | "blocked";

export interface ShotMarker {
  id: string;
  x: number; // [0, 1]
  y: number; // [0, 1]
  outcome?: ShotOutcome;
  size?: number; // radius override
  color?: string;
  label?: string;
}

export interface ShotMapLayerProps {
  shots: ShotMarker[];
  goalColor?: string;
  onTargetColor?: string;
  offTargetColor?: string;
  blockedColor?: string;
  defaultRadius?: number;
}

const OUTCOME_STROKE: Record<ShotOutcome, boolean> = {
  goal: false,
  on_target: false,
  off_target: true,
  blocked: true,
};

export function ShotMapLayer({
  shots,
  goalColor = "hsl(var(--primary))",
  onTargetColor = "hsl(var(--accent))",
  offTargetColor = "hsl(var(--muted-foreground))",
  blockedColor = "hsl(var(--destructive))",
  defaultRadius = 0.9,
}: ShotMapLayerProps) {
  const colorFor = (outcome?: ShotOutcome): string => {
    switch (outcome) {
      case "goal":
        return goalColor;
      case "on_target":
        return onTargetColor;
      case "off_target":
        return offTargetColor;
      case "blocked":
        return blockedColor;
      default:
        return onTargetColor;
    }
  };
  return (
    <g pointerEvents="none">
      {shots.map((s) => {
        const color = s.color ?? colorFor(s.outcome);
        const isOutline = s.outcome ? OUTCOME_STROKE[s.outcome] : false;
        const r = s.size ?? defaultRadius;
        return (
          <circle
            key={s.id}
            cx={toPitchX(s.x)}
            cy={toPitchY(s.y)}
            r={r}
            fill={isOutline ? "none" : color}
            stroke={color}
            strokeWidth={0.3}
          />
        );
      })}
    </g>
  );
}
