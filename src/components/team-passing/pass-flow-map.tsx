// Zonal pass flow — the pitch-based replacement for the origin → destination
// matrix. One arrow per zone we pass from: it points to where our COMPLETED
// passes from that zone arrive on average (both ends tagged only). Arrow width
// is volume, colour is completion of every pass played from that zone.
// Zones with too few measured passes are drawn as "low sample", not as an arrow.

import { ZONES, type ZoneFlow } from "@/lib/team-passing";
import { OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";
import { PitchFrame, px, pct, Empty } from "./passing-primitives";

const MIN_SAMPLE = 3;

function colorFor(acc: number | null): string {
  if (acc == null) return "currentColor";
  if (acc >= 80) return OUTCOME_COLOR.successful;
  if (acc >= 65) return OUTCOME_COLOR.neutral;
  return OUTCOME_COLOR.unsuccessful;
}

export function PassFlowMap({ flow }: { flow: readonly ZoneFlow[] }) {
  const drawable = flow.filter((f) => f.measured >= MIN_SAMPLE);
  if (drawable.length === 0) {
    return <Empty>Not enough completed passes with both ends tagged to draw a flow.</Empty>;
  }
  const max = Math.max(...drawable.map((f) => f.measured), 1);
  return (
    <div className="flex flex-col gap-2">
      <PitchFrame>
        <defs>
          {(["successful", "neutral", "unsuccessful"] as const).map((k) => (
            <marker
              key={k}
              id={`flow-head-${k}`}
              viewBox="0 0 10 10"
              refX="6"
              refY="5"
              markerWidth="3"
              markerHeight="3"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={OUTCOME_COLOR[k]} />
            </marker>
          ))}
        </defs>
        {ZONES.map((z) => (
          <rect
            key={z.index}
            x={px(z.xMin)}
            y={z.yMin}
            width={px(z.xMax - z.xMin)}
            height={z.yMax - z.yMin}
            fill="none"
            stroke="var(--pitch-line-soft)"
            strokeWidth={0.2}
            strokeDasharray="1 1"
          />
        ))}
        {flow.map((f) => {
          const z = ZONES[f.zone]!;
          const cx = px((z.xMin + z.xMax) / 2);
          const cy = (z.yMin + z.yMax) / 2;
          if (f.measured < MIN_SAMPLE) {
            return f.attempts > 0 ? (
              <text
                key={f.zone}
                x={cx}
                y={cy}
                textAnchor="middle"
                fontSize={2.8}
                fill="currentColor"
                opacity={0.45}
              >
                Low sample
              </text>
            ) : null;
          }
          // Cap the drawn length inside the zone grid so arrows stay readable;
          // direction is exact, length is scaled to at most one zone and a half.
          let ax = px(f.dx);
          let ay = f.dy;
          const len = Math.hypot(ax, ay);
          const cap = 40;
          if (len > cap) {
            ax = (ax / len) * cap;
            ay = (ay / len) * cap;
          }
          const key =
            f.accuracy == null
              ? "neutral"
              : f.accuracy >= 80
                ? "successful"
                : f.accuracy >= 65
                  ? "neutral"
                  : "unsuccessful";
          const w = 0.8 + (f.measured / max) * 2.6;
          return (
            <g key={f.zone}>
              <title>
                {`${z.label}: ${f.attempts} passes · ${pct(f.accuracy)} completed · ${f.measured} measured · ${pct(f.forwardShare)} forward`}
              </title>
              <circle cx={cx} cy={cy} r={w * 0.8} fill={colorFor(f.accuracy)} opacity={0.9} />
              {len > 1 ? (
                <line
                  x1={cx}
                  y1={cy}
                  x2={cx + ax}
                  y2={cy + ay}
                  stroke={colorFor(f.accuracy)}
                  strokeWidth={w}
                  strokeLinecap="round"
                  opacity={0.85}
                  markerEnd={`url(#flow-head-${key})`}
                />
              ) : null}
              <text
                x={cx}
                y={z.yMax - 2}
                textAnchor="middle"
                fontSize={2.8}
                fill="currentColor"
                opacity={0.75}
              >
                {f.attempts} · {pct(f.accuracy)}
              </text>
            </g>
          );
        })}
      </PitchFrame>
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: OUTCOME_COLOR.successful }} />
          80%+ completed
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: OUTCOME_COLOR.neutral }} />
          65–79%
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: OUTCOME_COLOR.unsuccessful }} />
          under 65%
        </span>
        <span>Thicker arrow = more passes. Zones under {MIN_SAMPLE} measured passes are not drawn.</span>
      </div>
    </div>
  );
}
