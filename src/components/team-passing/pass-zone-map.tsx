// Pass completion by zone — where we play from, and how often it arrives.
// Shading is volume, the number is completion. Zones with nothing tagged stay
// empty rather than showing 0%.

import { ZONES } from "@/lib/team-passing";
import type { ZoneCell } from "@/lib/team-passing";
import { PitchFrame, px, pct } from "./passing-primitives";

export function PassZoneMap({ zones }: { zones: readonly ZoneCell[] }) {
  const max = Math.max(...zones.map((z) => z.attempts), 1);
  return (
    <PitchFrame>
      {ZONES.map((z) => {
        const cell = zones[z.index]!;
        const share = cell.attempts / max;
        return (
          <g key={z.index}>
            <rect
              x={px(z.xMin)}
              y={z.yMin}
              width={px(z.xMax - z.xMin)}
              height={z.yMax - z.yMin}
              fill="hsl(var(--primary))"
              opacity={cell.attempts === 0 ? 0.02 : 0.1 + share * 0.55}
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
            {cell.attempts > 0 ? (
              <>
                <text
                  x={px((z.xMin + z.xMax) / 2)}
                  y={(z.yMin + z.yMax) / 2 - 1}
                  textAnchor="middle"
                  fontSize={6}
                  fontWeight={600}
                  fill="currentColor"
                >
                  {pct(cell.accuracy)}
                </text>
                <text
                  x={px((z.xMin + z.xMax) / 2)}
                  y={(z.yMin + z.yMax) / 2 + 4.5}
                  textAnchor="middle"
                  fontSize={3.4}
                  fill="currentColor"
                  opacity={0.7}
                >
                  {cell.completed}/{cell.attempts}
                </text>
              </>
            ) : (
              <text
                x={px((z.xMin + z.xMax) / 2)}
                y={(z.yMin + z.yMax) / 2 + 1}
                textAnchor="middle"
                fontSize={3.2}
                fill="currentColor"
                opacity={0.4}
              >
                Not tagged
              </text>
            )}
          </g>
        );
      })}
    </PitchFrame>
  );
}
