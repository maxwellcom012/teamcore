// Attacking maps — presentation only. Every value arrives already computed by
// @/lib/team-attacking; nothing is derived here.

import { ShotGlyph, SHOT_TONE } from "@/components/analysis/shot-glyph";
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
        const outcome = p.goal ? "goal" : p.onTarget ? "on_target" : p.blocked ? "blocked" : "off_target";
        return (
          <g key={p.id}>
            <title>{`${p.goal ? "Goal" : p.onTarget ? "On target" : p.blocked ? "Blocked" : "Off target"} · xG ${p.xg == null ? "—" : p.xg.toFixed(2)}`}</title>
            <ShotGlyph x={px(p.x)} y={p.y} radius={r} outcome={outcome} />
          </g>
        );
      })}
    </PitchFrame>
  );
}

export function ShotMapLegend() {
  const items = [
    { label: "Goal", color: SHOT_TONE.goal },
    { label: "On target", color: SHOT_TONE.on_target },
    { label: "Blocked", color: SHOT_TONE.blocked },
    { label: "Off target", color: SHOT_TONE.off_target },
  ];
  return (
    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <svg width="16" height="16" viewBox="-5 -5 10 10" aria-hidden="true">
            <ShotGlyph x={0} y={0} radius={2.8} outcome={i.label === "Goal" ? "goal" : i.label === "On target" ? "on_target" : i.label === "Blocked" ? "blocked" : "off_target"} />
          </svg>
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
        const cell = zones[z.index];
        if (!cell) return null;
        const share = cell.shots / max;
        return (
          <g key={z.index}>
            <rect
              x={px(z.xMin)}
              y={z.yMin}
              width={px(z.xMax - z.xMin)}
              height={z.yMax - z.yMin}
              fill="var(--chart-1)"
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
