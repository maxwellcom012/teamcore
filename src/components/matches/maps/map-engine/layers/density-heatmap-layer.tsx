// Professional touch heatmap layer.
//
// Presentation only: it takes the events the engine already filtered (period,
// player, team, event family) and paints a kernel-density field as a smoothly
// interpolated image under the pitch markings — no green block grid, no
// invented data. Sparse samples are labelled instead of being exaggerated.

import { useMemo } from "react";
import {
  computeDensityField,
  densityPoints,
  MIN_CONFIDENT_SAMPLE,
  type DensityAnchor,
} from "../kde";
import { useLayerContext } from "./layer-context";

/** Cool → warm ramp with an alpha ramp, so quiet zones stay transparent. */
const RAMP: ReadonlyArray<[number, [number, number, number], number]> = [
  [0.0, [8, 32, 90], 0],
  [0.14, [21, 78, 200], 0.32],
  [0.34, [14, 165, 233], 0.52],
  [0.52, [34, 197, 94], 0.66],
  [0.7, [234, 179, 8], 0.78],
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

/** Legend gradient stops, shared so the card legend matches the pitch exactly. */
export const DENSITY_RAMP_CSS = RAMP.map(
  ([stop, c]) => `rgb(${c[0]} ${c[1]} ${c[2]}) ${Math.round(stop * 100)}%`,
).join(", ");

export function DensityHeatmapLayer({
  anchor = "start",
  bandwidthM = 6,
  opacity = 0.92,
}: {
  anchor?: DensityAnchor;
  /** Kernel width in metres — larger is smoother. */
  bandwidthM?: number;
  opacity?: number;
}) {
  const { events } = useLayerContext();

  const { href, total } = useMemo(() => {
    const points = densityPoints(events, anchor);
    if (!points.length) return { href: null as string | null, total: 0 };
    const field = computeDensityField(points, { bandwidthM });
    if (typeof document === "undefined") return { href: null, total: points.length };

    const canvas = document.createElement("canvas");
    canvas.width = field.cols;
    canvas.height = field.rows;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { href: null, total: points.length };
    const img = ctx.createImageData(field.cols, field.rows);
    for (let i = 0; i < field.values.length; i++) {
      const [r, g, b, a] = rampAt(field.values[i]!);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = Math.round(a * 255);
    }
    ctx.putImageData(img, 0, 0);
    return { href: canvas.toDataURL("image/png"), total: points.length };
  }, [events, anchor, bandwidthM]);

  if (!total) return null;

  return (
    <g pointerEvents="none">
      {href && (
        <image
          href={href}
          x={0}
          y={0}
          width={150}
          height={100}
          preserveAspectRatio="none"
          opacity={opacity}
          style={{ imageRendering: "auto" }}
        />
      )}
      {total < MIN_CONFIDENT_SAMPLE && (
        <g>
          <rect x={44} y={2.4} width={62} height={7} rx={1.6} fill="var(--pitch-surface)" opacity={0.86} />
          <text
            x={75}
            y={7.4}
            textAnchor="middle"
            fontSize={3.4}
            fontWeight={700}
            className="fill-foreground"
          >
            Limited sample — {total} touch{total === 1 ? "" : "es"} only
          </text>
        </g>
      )}
    </g>
  );
}
