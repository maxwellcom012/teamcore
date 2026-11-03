// Pass sonars — one per zone. Wedge length = share of the zone's passes played
// in that direction, wedge colour = completion. Presentation only: every count
// arrives computed by @/lib/team-passing (sonar), our team attacking right.

import type { ZoneSonar } from "@/lib/team-passing";
import { ZONES } from "@/lib/team-passing/zones";
import { SONAR_SECTORS } from "@/lib/team-passing";
import { PitchFrame, px, Empty, pct } from "./passing-primitives";

const MAX_R = 13;
const MIN_SAMPLE = 5;

function tone(acc: number | null): string {
  if (acc == null) return "var(--muted-foreground)";
  if (acc >= 80) return "var(--chart-2)";
  if (acc >= 60) return "var(--chart-4)";
  return "var(--destructive)";
}

function wedge(cx: number, cy: number, r: number, sector: number): string {
  const step = (2 * Math.PI) / SONAR_SECTORS;
  const a0 = sector * step - step / 2 + 0.04;
  const a1 = sector * step + step / 2 - 0.04;
  const p = (a: number) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
  return `M${cx},${cy} L${p(a0)} A${r},${r} 0 0 1 ${p(a1)} Z`;
}

export function PassSonarMap({ sonar }: { sonar: readonly ZoneSonar[] }) {
  const total = sonar.reduce((n, z) => n + z.measured, 0);
  if (total === 0) return <Empty>No pass has both a start and an end point tagged yet.</Empty>;
  return (
    <div className="flex flex-col gap-3">
      <PitchFrame>
        {sonar.map((z) => {
          const zone = ZONES[z.zone]!;
          const cx = px((zone.xMin + zone.xMax) / 2);
          const cy = (zone.yMin + zone.yMax) / 2;
          const peak = Math.max(1, ...z.sectors.map((s) => s.attempts));
          const thin = z.measured < MIN_SAMPLE;
          return (
            <g key={z.zone} opacity={thin ? 0.35 : 1}>
              <circle cx={cx} cy={cy} r={MAX_R} fill="none" stroke="var(--border)" strokeWidth={0.2} strokeDasharray="0.8 0.8" />
              {z.sectors.map((s, i) =>
                s.attempts === 0 ? null : (
                  <path
                    key={i}
                    d={wedge(cx, cy, Math.max(2, (s.attempts / peak) * MAX_R), i)}
                    fill={tone(s.attempts ? (s.completed * 100) / s.attempts : null)}
                    fillOpacity={0.85}
                  >
                    <title>{`${zone.label}: ${s.attempts} passes, ${pct((s.completed * 100) / s.attempts)} completed`}</title>
                  </path>
                ),
              )}
              <text x={cx} y={zone.yMax - 2} textAnchor="middle" fontSize={2.6} fill="var(--muted-foreground)">
                {z.measured}
              </text>
            </g>
          );
        })}
      </PitchFrame>
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
        {[
          ["80%+ completed", "var(--chart-2)"],
          ["60–79%", "var(--chart-4)"],
          ["Under 60%", "var(--destructive)"],
        ].map(([l, c]) => (
          <span key={l} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: c }} />
            {l}
          </span>
        ))}
        <span>Faded zones: fewer than {MIN_SAMPLE} passes.</span>
      </div>
    </div>
  );
}
