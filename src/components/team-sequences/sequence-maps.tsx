// Phase 8.4 — team sequence maps. Presentation only: every point, path and
// count arrives already computed by the shared Sequence Engine aggregate.
// Coordinates are the engine's oriented frame (we always attack towards +x).

import type {
  ChannelCounts,
  SequenceSpatialPath,
  SequenceSpatialPoint,
} from "@/lib/sequences";
import { Empty, PitchFrame, px } from "@/components/team-passing/passing-primitives";

const FINAL_THIRD_X = 66.67;
const BOX_X = 83.5;

/** Where our possessions begin. One dot per sequence with a tagged start. */
export function SequenceStartMap({
  points,
  highlight,
}: {
  points: readonly SequenceSpatialPoint[];
  /** Outcomes drawn in the accent colour (e.g. shots and goals). */
  highlight?: (p: SequenceSpatialPoint) => boolean;
}) {
  if (points.length === 0) {
    return <Empty>No sequence has a tagged start location in this selection.</Empty>;
  }
  return (
    <PitchFrame>
      {points.map((p) => {
        const hot = highlight?.(p) ?? false;
        return (
          <circle
            key={p.sequenceId}
            cx={px(p.point.x)}
            cy={p.point.y}
            r={hot ? 1.5 : 1.1}
            fill={hot ? "hsl(var(--primary))" : "currentColor"}
            opacity={hot ? 0.95 : 0.45}
          />
        );
      })}
    </PitchFrame>
  );
}

/** Start → end of each build-up possession, as a thin straight arrow. */
export function SequenceProgressionMap({ paths }: { paths: readonly SequenceSpatialPath[] }) {
  if (paths.length === 0) {
    return (
      <Empty>
        No build-up possession has both a tagged start and a tagged end location, so progression
        cannot be drawn.
      </Empty>
    );
  }
  return (
    <PitchFrame>
      <defs>
        <marker id="seq-arrow" markerWidth={4} markerHeight={4} refX={3} refY={2} orient="auto">
          <path d="M0,0 L4,2 L0,4 z" fill="currentColor" />
        </marker>
      </defs>
      {paths.map((p) => (
        <line
          key={p.sequenceId}
          x1={px(p.start.x)}
          y1={p.start.y}
          x2={px(p.end.x)}
          y2={p.end.y}
          stroke={p.reachedBox || p.reachedFinalThird ? "hsl(var(--primary))" : "currentColor"}
          strokeWidth={0.35}
          opacity={p.reachedFinalThird ? 0.8 : 0.3}
          markerEnd="url(#seq-arrow)"
        />
      ))}
    </PitchFrame>
  );
}

/**
 * Entry channels. The engine records WHICH channel an entry travelled through,
 * not an exact entry coordinate — so the map shades the channel band instead of
 * inventing a point.
 */
export function EntryChannelMap({
  counts,
  area,
}: {
  counts: ChannelCounts;
  area: "final_third" | "box";
}) {
  const xMin = area === "box" ? BOX_X : FINAL_THIRD_X;
  const yBounds: [number, number] = area === "box" ? [21, 79] : [0, 100];
  const bands = [
    { key: "left" as const, label: "Left", from: yBounds[0], to: yBounds[0] + (yBounds[1] - yBounds[0]) / 3 },
    {
      key: "central" as const,
      label: "Central",
      from: yBounds[0] + (yBounds[1] - yBounds[0]) / 3,
      to: yBounds[0] + (2 * (yBounds[1] - yBounds[0])) / 3,
    },
    {
      key: "right" as const,
      label: "Right",
      from: yBounds[0] + (2 * (yBounds[1] - yBounds[0])) / 3,
      to: yBounds[1],
    },
  ];
  const max = Math.max(counts.left, counts.central, counts.right, 1);
  const total = counts.left + counts.central + counts.right + counts.unknown;

  if (total === 0) {
    return <Empty>No measurable entries in this selection.</Empty>;
  }

  return (
    <div className="flex flex-col gap-1">
      <PitchFrame>
        {bands.map((b) => {
          const value = counts[b.key];
          return (
            <g key={b.key}>
              <rect
                x={px(xMin)}
                y={b.from}
                width={px(100 - xMin)}
                height={b.to - b.from}
                fill="hsl(var(--primary))"
                opacity={value === 0 ? 0.04 : 0.12 + (value / max) * 0.5}
              />
              <text
                x={px((xMin + 100) / 2)}
                y={(b.from + b.to) / 2 + 1}
                textAnchor="middle"
                fontSize={5}
                fontWeight={600}
                fill="currentColor"
              >
                {value}
              </text>
              <text
                x={px((xMin + 100) / 2)}
                y={(b.from + b.to) / 2 + 5.5}
                textAnchor="middle"
                fontSize={3}
                fill="currentColor"
                opacity={0.65}
              >
                {b.label}
              </text>
            </g>
          );
        })}
      </PitchFrame>
      {counts.unknown > 0 ? (
        <p className="text-[11px] text-muted-foreground">
          {counts.unknown} entries have no tagged channel and are not placed on the pitch.
        </p>
      ) : null}
    </div>
  );
}
