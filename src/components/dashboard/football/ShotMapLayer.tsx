// Shot map layer — renders shot markers provided by the caller.
import { ShotGlyph, SHOT_TONE } from "@/components/analysis/shot-glyph";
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

export function ShotMapLayer({
  shots,
  goalColor = SHOT_TONE.goal,
  onTargetColor = SHOT_TONE.on_target,
  offTargetColor = SHOT_TONE.off_target,
  blockedColor = SHOT_TONE.blocked,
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
        const r = s.size ?? defaultRadius;
        return (
          <g key={s.id}>
            {s.label && <title>{s.label}</title>}
            <ShotGlyph x={toPitchX(s.x)} y={toPitchY(s.y)} radius={r}
              outcome={s.outcome ?? "unknown"} color={color} />
          </g>
        );
      })}
    </g>
  );
}
