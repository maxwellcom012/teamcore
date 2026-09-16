// Shot markers — distinct glyphs per shot result so the box reads at a
// glance: goal = filled dot with halo, on target = solid dot, off target =
// hollow ring, blocked/own goal = cross. Presentation only.

import { EVENT_COLOR_OVERRIDE, OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";
import {
  isGoalEvent,
  isShotBlocked,
  isShotOnTarget,
} from "@/lib/matches/outcome-classification";
import { calculateShotXG } from "@/lib/analytics/xg";
import { densityScale } from "../density";
import { useMapViewport } from "../map-viewport";
import { isPortraitRect } from "../pitch-frames";
import { useLayerContext } from "./layer-context";


/** Baseline xG for a drawn shot, or null when the model has no usable input. */
function shotXg(e: {
  id: string;
  event_type: string;
  outcome: string;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  tags?: string[] | null;
}): number | null {
  return calculateShotXG({
    id: e.id,
    event_type: e.event_type,
    outcome: e.outcome,
    x_start: e.x_start ?? null,
    y_start: e.y_start ?? null,
    x_end: e.x_end ?? null,
    y_end: e.y_end ?? null,
    tags: e.tags ?? null,
  }).xg;
}

type Glyph = "goal" | "on" | "off" | "cross";

// Result meaning comes from the configured outcome taxonomy, so renaming or
// adding results (Goal / On Target / Off Target / Blocked) needs no code change.
function glyphOf(type: string, outcome: string): { glyph: Glyph; color: string } {
  if (type === "own_goal") return { glyph: "cross", color: EVENT_COLOR_OVERRIDE.own_goal };
  const e = { event_type: type, outcome };
  if (isGoalEvent(e)) return { glyph: "goal", color: EVENT_COLOR_OVERRIDE.goal };
  if (type === "penalty") return { glyph: "off", color: "#eab308" };
  if (isShotBlocked(e)) return { glyph: "cross", color: OUTCOME_COLOR.unsuccessful };
  if (isShotOnTarget(e)) return { glyph: "on", color: OUTCOME_COLOR.successful };
  return { glyph: "off", color: OUTCOME_COLOR.unsuccessful };
}

export function ShotPointsLayer({
  radius = 1.15,
  xgLabel = false,
}: {
  radius?: number;
  /**
   * Draw each attempt as a bubble at the arrow origin with its xG printed
   * inside, the professional shot-map convention. Presentation only.
   */
  xgLabel?: boolean;
}) {
  const { events, hoveredId, selectedIds, onHover, onSelect } = useLayerContext();
  const { base } = useMapViewport();
  // Upright framings rotate the whole stage, so numbers must be turned back
  // to stay readable on screen.
  const upright = isPortraitRect(base) ? true : false;
  const d = densityScale(events.length);

  // Goals are painted last so a goal is never hidden under a nearby attempt.
  const ordered = [...events].sort(
    (a, b) =>
      Number(glyphOf(a.event_type, a.outcome).glyph === "goal") -
      Number(glyphOf(b.event_type, b.outcome).glyph === "goal"),
  );
  return (
    <g>
      {ordered.map((e) => {
        if (e.x_start == null || e.y_start == null) return null;
        const x = e.x_start * 1.5;
        const y = e.y_start;
        const { glyph, color } = glyphOf(e.event_type, e.outcome);
        const active = hoveredId === e.id || selectedIds.has(e.id);
        const faded = !!hoveredId && hoveredId !== e.id;
        // Marker size carries chance quality: bigger dot = higher xG.
        const xg = shotXg(e);
        const quality = xg == null ? 1 : 0.8 + Math.min(1, xg / 0.5) * 0.9;
        // Never shrink a marker below a readable size — a low-xG goal from
        // distance must still be visible on the pitch.
        const r = active ? radius * 1.5 : Math.max(radius * 0.75, radius * d * quality);
        const handlers = {
          onMouseEnter: () => onHover(e.id),
          onMouseLeave: () => onHover(null),
          onClick: (ev: React.MouseEvent) => {
            ev.stopPropagation();
            onSelect(e.id, { additive: ev.ctrlKey || ev.metaKey });
          },
          style: { cursor: "pointer" as const },
        };

        if (xgLabel) {
          // One readable bubble per attempt: the circle must fit the number, so
          // its radius is fixed rather than scaled by chance quality.
          const br = active ? 3.4 : 3;
          const dashed = glyph === "cross";
          return (
            <g key={e.id} opacity={faded ? 0.22 : 1}>
              {(glyph === "goal" || active) && (
                <circle cx={x} cy={y} r={br * 1.5} fill={color} opacity={0.18} pointerEvents="none" />
              )}
              <circle
                cx={x}
                cy={y}
                r={br}
                fill="var(--pitch-surface)"
                fillOpacity={0.92}
                stroke={color}
                strokeWidth={glyph === "goal" ? 0.7 : 0.42}
                strokeDasharray={dashed ? "0.9 0.7" : undefined}
                {...handlers}
              />
              <text
                x={x}
                y={y + 0.85}
                transform={upright ? `rotate(90 ${x} ${y})` : undefined}
                textAnchor="middle"
                fontSize={2.4}
                fontWeight={700}
                fill={color}
                pointerEvents="none"

              >
                {xg == null ? "—" : xg.toFixed(2).replace(/^0/, "")}
              </text>
            </g>
          );
        }

        return (
          <g key={e.id} opacity={faded ? 0.22 : 1}>
            {(glyph === "goal" || active) && (
              <circle cx={x} cy={y} r={r * 2.5} fill={color} opacity={0.2} pointerEvents="none" />
            )}
            {glyph === "cross" ? (
              <g {...handlers}>
                <path
                  d={`M ${x - r} ${y - r} L ${x + r} ${y + r} M ${x + r} ${y - r} L ${x - r} ${y + r}`}
                  stroke={color}
                  strokeWidth={0.45}
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            ) : (
              <circle
                cx={x}
                cy={y}
                r={r}
                fill={glyph === "off" ? "none" : color}
                stroke={glyph === "off" ? color : "var(--pitch-surface)"}
                strokeWidth={glyph === "off" ? 0.42 : 0.24}
                {...handlers}
              />
            )}
            {active && xg != null && (
              <text
                x={x}
                y={y - r * 2.2}
                textAnchor="middle"
                fontSize={2.8}
                fontWeight={700}
                fill={color}
                paintOrder="stroke"
                stroke="var(--pitch-surface)"
                strokeWidth={0.8}
                pointerEvents="none"
              >
                {`xG ${xg.toFixed(2)}`}
              </text>
            )}
            {glyph === "goal" && (
              <circle
                cx={x}
                cy={y}
                r={r * 1.8}
                fill="none"
                stroke={color}
                strokeWidth={0.28}
                pointerEvents="none"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

