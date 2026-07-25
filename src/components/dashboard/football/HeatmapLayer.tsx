// Heatmap layer — renders pre-computed cells provided by the caller.
// No binning, no smoothing, no aggregation.
import { toPitchX, toPitchY } from "./pitch-geometry";

export interface HeatmapCell {
  x: number; // [0, 1] cell center
  y: number; // [0, 1] cell center
  width: number; // [0, 1] cell width
  height: number; // [0, 1] cell height
  intensity: number; // [0, 1]
}

export interface HeatmapLayerProps {
  cells: HeatmapCell[];
  color?: string;
  opacity?: number;
}

export function HeatmapLayer({
  cells,
  color = "hsl(var(--primary))",
  opacity = 1,
}: HeatmapLayerProps) {
  return (
    <g pointerEvents="none">
      {cells.map((c, i) => {
        const w = toPitchX(c.width);
        const h = toPitchY(c.height);
        const cx = toPitchX(c.x) - w / 2;
        const cy = toPitchY(c.y) - h / 2;
        return (
          <rect
            key={i}
            x={cx}
            y={cy}
            width={w}
            height={h}
            fill={color}
            opacity={Math.max(0, Math.min(1, c.intensity)) * opacity}
          />
        );
      })}
    </g>
  );
}
