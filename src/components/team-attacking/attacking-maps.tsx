// Attacking maps — presentation only. Every value arrives already computed by
// @/lib/team-attacking; nothing is derived here.

import { ZONES } from "@/lib/team-passing";
import type { ShotChannelRow, ShotPoint, ShotZoneCell } from "@/lib/team-attacking";
import { CHANNELS } from "@/components/matches/maps/map-engine/channels";
import { Empty, PitchFrame, px, fmt } from "@/components/team-passing/passing-primitives";

/** Shot map: one dot per canonical shot attempt, sized by xG when available. */
export function TeamShotMap({ points }: { points: readonly ShotPoint[] }) {
  if (points.length === 0) {
    return <Empty>No shot has a tagged location in the selected matches.</Empty>;
  }
  return (
    <PitchFrame>
      {points.map((p) => {
        const r = p.xg == null ? 1.1 : 1 + Math.min(1, p.xg / 0.4) * 1.9;
        const color = p.goal
          ? "#22c55e"
          : p.onTarget
            ? "#3b82f6"
            : p.blocked
              ? "#f97316"
              : "#94a3b8";
        return (
          <g key={p.id}>
            {p.goal ? (
              <circle cx={px(p.x)} cy={p.y} r={r * 2.4} fill={color} opacity={0.18} />
            ) : null}
            <circle
              cx={px(p.x)}
              cy={p.y}
              r={r}
              fill={p.onTarget || p.goal ? color : "none"}
              stroke={color}
              strokeWidth={0.4}
            />
          </g>
        );
      })}
    </PitchFrame>
  );
}

export function ShotMapLegend() {
  const items = [
    { label: "Goal", color: "#22c55e" },
    { label: "On target", color: "#3b82f6" },
    { label: "Blocked", color: "#f97316" },
    { label: "Off target", color: "#94a3b8" },
  ];
  return (
    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: i.color }}
          />
          {i.label}
        </span>
      ))}
      <span>Dot size = xG (shots without a valued location keep the smallest dot).</span>
    </div>
  );
}

/** Shot origin zones — volume shading with shots / goals per zone. */
export function ShotZoneMap({ zones }: { zones: readonly ShotZoneCell[] }) {
  const max = Math.max(...zones.map((z) => z.shots), 1);
  return (
    <PitchFrame>
      {ZONES.map((z) => {
        const cell = zones[z.index]!;
        const share = cell.shots / max;
        return (
          <g key={z.index}>
            <rect
              x={px(z.xMin)}
              y={z.yMin}
              width={px(z.xMax - z.xMin)}
              height={z.yMax - z.yMin}
              fill="hsl(var(--primary))"
              opacity={cell.shots === 0 ? 0.02 : 0.1 + share * 0.55}
            />
            <rect
              x={px(z.xMin)}
              y={z.yMin}
              width={px(z.xMax - z.xMin)}
              height={z.yMax - z.yMin}
              fill="none"
              stroke="var(--pitch-line-soft)"
              strokeWidth={0.2}
            />
            {cell.shots > 0 ? (
              <>
                <text
                  x={px((z.xMin + z.xMax) / 2)}
                  y={(z.yMin + z.yMax) / 2 - 1}
                  textAnchor="middle"
                  fontSize={4.4}
                  fontWeight={700}
                  fill="currentColor"
                >
                  {cell.shots}
                </text>
                <text
                  x={px((z.xMin + z.xMax) / 2)}
                  y={(z.yMin + z.yMax) / 2 + 4}
                  textAnchor="middle"
                  fontSize={3}
                  fill="currentColor"
                  opacity={0.7}
                >
                  {`${cell.goals} goals · xG ${cell.xg == null ? "—" : fmt(cell.xg, 2)}`}
                </text>
              </>
            ) : null}
          </g>
        );
      })}
    </PitchFrame>
  );
}

/** Shots by attacking channel — lanes drawn on the pitch, facing their goal. */
export function ShotChannelMap({ channels }: { channels: readonly ShotChannelRow[] }) {
  const max = Math.max(...channels.map((c) => c.shots), 1);
  return (
    <PitchFrame>
      {CHANNELS.map((def) => {
        const row = channels.find((c) => c.channel === def.key);
        const shots = row?.shots ?? 0;
        return (
          <g key={def.key}>
            <rect
              x={0}
              y={def.yMin}
              width={px(100)}
              height={def.yMax - def.yMin}
              fill={def.color}
              opacity={shots === 0 ? 0.04 : 0.1 + (shots / max) * 0.4}
            />
            <text x={2} y={(def.yMin + def.yMax) / 2 + 1} fontSize={3.4} fill="currentColor">
              {`${def.label} · ${shots} shots · ${row?.goals ?? 0} goals`}
            </text>
          </g>
        );
      })}
    </PitchFrame>
  );
}
