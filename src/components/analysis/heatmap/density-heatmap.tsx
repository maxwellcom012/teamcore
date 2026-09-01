// Reusable smooth density heatmap.
//
// Presentation only: it receives already-filtered, already-oriented touch
// points (see lib/player-analysis/core/heatmap.ts) and paints the kernel
// density field as a bilinearly smoothed image under a professional pitch.
// Because it knows nothing about players or matches, the same component can
// later serve player comparison, match comparison and team analysis.

import { useMemo, useRef, useState } from "react";

import {
  computeDensityField,
  pointsNear,
  sampleField,
  type HeatmapMode,
  type HeatmapPoint,
} from "@/lib/player-analysis/core/heatmap";
import { ProPitch } from "./pro-pitch";

/** Cool → warm ramp used by professional analysis tools, with an alpha ramp. */
const RAMP: ReadonlyArray<[number, [number, number, number], number]> = [
  [0.0, [8, 32, 90], 0],
  [0.14, [21, 78, 200], 0.35],
  [0.34, [14, 165, 233], 0.55],
  [0.52, [34, 197, 94], 0.68],
  [0.7, [234, 179, 8], 0.8],
  [0.86, [249, 115, 22], 0.88],
  [1.0, [239, 68, 68], 0.95],
];

function rampAt(t: number): [number, number, number, number] {
  const v = Math.max(0, Math.min(1, t));
  for (let i = 1; i < RAMP.length; i++) {
    const [s1, c1, a1] = RAMP[i]!;
    if (v <= s1) {
      const [s0, c0, a0] = RAMP[i - 1]!;
      const f = s1 === s0 ? 0 : (v - s0) / (s1 - s0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
        a0 + (a1 - a0) * f,
      ];
    }
  }
  const last = RAMP[RAMP.length - 1]!;
  return [last[1][0], last[1][1], last[1][2], last[2]];
}

export const HEAT_LEGEND_CSS = RAMP.map(
  ([stop, c]) => `rgb(${c[0]} ${c[1]} ${c[2]}) ${Math.round(stop * 100)}%`,
).join(", ");

export interface DensityHeatmapProps {
  points: HeatmapPoint[];
  mode: HeatmapMode;
  /** Distinct matches in scope — absolute mode divides by this. */
  matchCount: number;
  /** Kernel bandwidth in metres. */
  bandwidthM?: number;
  /** Radius used for local inspection readouts, in metres. */
  inspectRadiusM?: number;
  /** Click on the pitch → the events contributing to that region. */
  onInspect?: (info: { x: number; y: number; points: HeatmapPoint[] }) => void;
  className?: string;
}

export function DensityHeatmap({
  points,
  mode,
  matchCount,
  bandwidthM = 5.5,
  inspectRadiusM = 8,
  onInspect,
  className,
}: DensityHeatmapProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; px: number; py: number } | null>(null);

  const field = useMemo(
    () => computeDensityField(points, { mode, matchCount, bandwidthM }),
    [points, mode, matchCount, bandwidthM],
  );

  // The field is painted at grid resolution and stretched by the browser, which
  // gives true bilinear smoothing instead of visible square cells.
  const imageUrl = useMemo(() => {
    if (typeof document === "undefined" || field.total === 0) return null;
    const canvas = document.createElement("canvas");
    canvas.width = field.cols;
    canvas.height = field.rows;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const img = ctx.createImageData(field.cols, field.rows);
    for (let i = 0; i < field.values.length; i++) {
      const t = field.values[i]!;
      const [r, g, b, a] = rampAt(t);
      const o = i * 4;
      img.data[o] = r;
      img.data[o + 1] = g;
      img.data[o + 2] = b;
      // Fade out the faintest tail so pitch structure stays readable.
      img.data[o + 3] = Math.round(255 * a * Math.min(1, t / 0.12));
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL("image/png");
  }, [field]);

  const localCount = hover ? pointsNear(points, hover.x, hover.y, inspectRadiusM).length : 0;
  const localDensity = hover ? sampleField(field, hover.x, hover.y) : 0;

  const onMove = (ev: React.MouseEvent<HTMLDivElement>) => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const fx = ((ev.clientX - r.left) / r.width) * 100;
    const fy = ((ev.clientY - r.top) / r.height) * 100;
    if (fx < 0 || fx > 100 || fy < 0 || fy > 100) return setHover(null);
    setHover({ x: fx, y: fy, px: ev.clientX - r.left, py: ev.clientY - r.top });
  };

  return (
    <div
      ref={wrapRef}
      className={"relative " + (className ?? "")}
      onMouseMove={onMove}
      onMouseLeave={() => setHover(null)}
      onClick={() => {
        if (!hover || !onInspect) return;
        onInspect({
          x: hover.x,
          y: hover.y,
          points: pointsNear(points, hover.x, hover.y, inspectRadiusM),
        });
      }}
      style={{ cursor: onInspect ? "crosshair" : "default" }}
    >
      <ProPitch
        lineColor="var(--border)"
        fillColor="transparent"
        overlay={
          hover ? (
            <circle
              cx={(hover.x / 100) * 105}
              cy={(hover.y / 100) * 68}
              r={(inspectRadiusM / 105) * 105}
              fill="none"
              stroke="var(--foreground)"
              strokeOpacity={0.35}
              strokeWidth={0.25}
              strokeDasharray="1 1"
            />
          ) : null
        }
      >
        {imageUrl && (
          <image
            href={imageUrl}
            x={0}
            y={0}
            width={105}
            height={68}
            preserveAspectRatio="none"
            style={{ imageRendering: "auto" }}
          />
        )}
      </ProPitch>

      {hover && field.total > 0 && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-2 py-1 text-[11px] shadow-md"
          style={{ left: hover.px, top: Math.max(0, hover.py - 6) }}
        >
          <p className="font-semibold tabular-nums">
            {Math.round(localDensity * 100)}%{" "}
            <span className="font-normal text-muted-foreground">
              {mode === "absolute" ? "of reference density" : "of peak activity"}
            </span>
          </p>
          <p className="tabular-nums text-muted-foreground">
            {localCount} action{localCount === 1 ? "" : "s"} within {inspectRadiusM} m
          </p>
          {onInspect && localCount > 0 && (
            <p className="text-[10px] text-muted-foreground">Click to list these actions</p>
          )}
        </div>
      )}
    </div>
  );
}
