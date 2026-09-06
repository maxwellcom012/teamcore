// Channels layer — the five tactical lanes rendered as colored washes with a
// per-lane direction arrow, share % and action count. Presentation only: it
// buckets the already-filtered events handed down by the engine using the
// exact point the map's filter tests (the action origin by default).
//
// Drawn in the shared 150x100 pitch space, attacking to the right. With
// `toward="defend"` the glow and the arrows flip toward our own goal —
// used by the Defensive Channel Analysis ("where we were attacked").

import { useId } from "react";
import { CHANNELS, channelOfY, startPoint } from "../channels";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { useLayerContext } from "./layer-context";

const X0 = 0.75; // left touchline
const X1 = 149.25; // right touchline

/** Small filled arrowhead at (x2,y2), pointing away from (x1,y1). */
function arrowHeadPath(x1: number, y1: number, x2: number, y2: number, size: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const bx = x2 - ux * size * 1.7;
  const by = y2 - uy * size * 1.7;
  return `M ${x2} ${y2} L ${bx + nx * size} ${by + ny * size} L ${bx - nx * size} ${by - ny * size} Z`;
}

export function ChannelsLayer({
  pointOf = startPoint,
  toward = "attack",
  labelX = 75,
  noun = "actions",
  showTypes = false,
}: {
  /** The exact point the channel test uses — must match the map's filter. */
  pointOf?: (e: OverlayEvent) => { x: number; y: number } | null;
  /** "attack": glow + arrows toward the opposition goal. "defend": toward ours. */
  toward?: "attack" | "defend";
  /** Pitch-space x where the % / count labels sit (75 = centre, 104 = box edge). */
  labelX?: number;
  /** Noun shown under each count ("attacks", "attacks against", "entries"). */
  noun?: string;
  /** Also list the tagged action types making up each lane. */
  showTypes?: boolean;
}) {
  const { events } = useLayerContext();
  const uid = useId().replace(/:/g, "");

  const counts = new Map<string, number>();
  const typeCounts = new Map<string, Map<string, number>>();
  let total = 0;
  for (const e of events) {
    const p = pointOf(e);
    if (!p) continue;
    const key = channelOfY(p.y).key;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const byType = typeCounts.get(key) ?? new Map<string, number>();
    byType.set(e.event_type, (byType.get(e.event_type) ?? 0) + 1);
    typeCounts.set(key, byType);
    total += 1;
  }

  /** "Tackle 4 · Interception 2 · Clearance 1" for one lane. */
  const typeSummary = (key: string): string => {
    const byType = typeCounts.get(key);
    if (!byType?.size) return "";
    return [...byType.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([type, n]) => `${EVENT_DEF_MAP[type]?.label ?? type} ${n}`)
      .join(" · ");
  };

  const arrowFrom = toward === "attack" ? labelX - 23 : labelX + 23;
  const arrowTo = toward === "attack" ? labelX + 23 : labelX - 23;

  return (
    <g pointerEvents="none">
      <defs>
        {CHANNELS.map((c, i) => (
          <linearGradient
            key={c.key}
            id={`ch-${uid}-${i}`}
            gradientUnits="userSpaceOnUse"
            x1={toward === "attack" ? X0 : X1}
            y1={0}
            x2={toward === "attack" ? X1 : X0}
            y2={0}
          >
            <stop offset="0%" stopColor={c.color} stopOpacity={0.05} />
            <stop offset="55%" stopColor={c.color} stopOpacity={0.1} />
            <stop offset="100%" stopColor={c.color} stopOpacity={0.32} />
          </linearGradient>
        ))}
      </defs>

      {/* Lane washes */}
      {CHANNELS.map((c, i) => (
        <rect
          key={c.key}
          x={X0}
          y={c.yMin}
          width={X1 - X0}
          height={c.yMax - c.yMin}
          fill={`url(#ch-${uid}-${i})`}
        />
      ))}

      {/* Dashed lane separators */}
      {[20, 40, 60, 80].map((y) => (
        <line
          key={y}
          x1={X0}
          y1={y}
          x2={X1}
          y2={y}
          stroke="var(--pitch-line)"
          strokeWidth={0.28}
          strokeDasharray="1.8 1.8"
          opacity={0.45}
        />
      ))}

      {/* Per-lane direction arrow + share label */}
      {CHANNELS.map((c) => {
        const cy = (c.yMin + c.yMax) / 2;
        const n = counts.get(c.key) ?? 0;
        const share = total ? Math.round((n / total) * 100) : 0;
        return (
          <g key={c.key}>
            <line
              x1={arrowFrom}
              y1={cy}
              x2={arrowTo}
              y2={cy}
              stroke={c.color}
              strokeWidth={0.4}
              strokeLinecap="round"
              opacity={0.55}
            />
            <path d={arrowHeadPath(arrowFrom, cy, arrowTo, cy, 1.15)} fill={c.color} opacity={0.85} />
            <text
              x={labelX}
              y={cy - 1.4}
              textAnchor="middle"
              fontSize={6.2}
              fontWeight={800}
              fill={c.color}
              paintOrder="stroke"
              stroke="var(--pitch-surface)"
              strokeWidth={0.9}
            >
              {share}%
            </text>
            <text
              x={labelX}
              y={cy + 4.6}
              textAnchor="middle"
              fontSize={2.7}
              fontWeight={600}
              className="fill-foreground"
              opacity={0.85}
              paintOrder="stroke"
              stroke="var(--pitch-surface)"
              strokeWidth={0.7}
            >
              {n} {noun}
            </text>
            {showTypes && n > 0 && (
              <text
                x={labelX}
                y={cy + 8.2}
                textAnchor="middle"
                fontSize={2.3}
                fontWeight={500}
                className="fill-foreground"
                opacity={0.72}
                paintOrder="stroke"
                stroke="var(--pitch-surface)"
                strokeWidth={0.65}
              >
                {typeSummary(c.key)}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
