// Goal-frame view for the Shot Map: one bubble per shot with a tagged
// "Where on goal" placement, sized by canonical xG. Presentation only — all
// data comes from buildGoalFrame(), the same source the PDF draws.

import { useMemo, useState } from "react";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import {
  BODY_PART_LABEL,
  GOAL_FRAME_GEOMETRY as G,
  buildGoalFrame,
  xgRadius,
  type GoalFrameOutcome,
  type GoalFrameShot,
} from "@/lib/matches/goal-frame";
import { GOAL_PLACEMENT_LABEL } from "@/lib/matches/goal-placement";
import { SHOT_TONE } from "@/components/analysis/shot-glyph";

const TONE: Record<GoalFrameOutcome, string> = {
  goal: SHOT_TONE.goal,
  saved: SHOT_TONE.on_target,
  blocked: SHOT_TONE.blocked,
  off_target: SHOT_TONE.off_target,
};
const LABEL: Record<GoalFrameOutcome, string> = {
  goal: "Goal",
  saved: "Saved",
  blocked: "Blocked",
  off_target: "Off target",
};

export function VizGoalFace({
  events,
  roster,
  data,
  title = "Goal frame — where shots went",
  faced = false,
  matchLabel,
  onOpenShot,
}: {
  /** Multi-match views: label each shot with its match (e.g. "vs Police FC · 2026-10-12"). */
  matchLabel?: Map<string, string>;
  /** When set, clicking a bubble opens that shot's video clip. */
  onOpenShot?: (shot: GoalFrameShot) => void;
  /** Shots our keeper faced: adds save %. */
  faced?: boolean;
  events?: OverlayEvent[];
  roster?: Map<string, { full_name?: string | null }>;
  /** Pre-built frame (e.g. from a server result); skips local building. */
  data?: import("@/lib/matches/goal-frame").GoalFrameData;
  title?: string;
}) {
  const built = useMemo(() => data ?? buildGoalFrame(events ?? []), [data, events]);
  const d = built;
  const [active, setActive] = useState<GoalFrameShot | null>(null);
  const placed = d.shots.length;
  const { mouth, post, ground } = G;

  const stat = (label: string, value: string) => (
    <div className="flex flex-col items-center">
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="text-2xl font-bold tabular-nums">{value}</span>
    </div>
  );

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="mb-3 flex min-w-0 items-baseline justify-between gap-3">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
          {placed}/{d.total} shots placed
        </span>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stat("Goals", String(d.goals))}
        {stat("xG", d.xg.toFixed(2))}
        {stat("On target", String(d.onTarget))}
        {faced && stat("Save %", d.onTarget > 0 ? `${Math.round(((d.onTarget - d.goals) / d.onTarget) * 100)}%` : "—")}
        {stat("Placed", String(placed))}
      </div>

      {placed === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
          No shot in this view has a goal placement tagged. Use “Where on goal” when tagging a shot.
        </p>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${G.width} ${G.height}`} className="mx-auto block w-full max-w-xl" role="img" aria-label="Goal frame shot placement">
            <defs>
              <pattern id="gf-net" width="3" height="3" patternUnits="userSpaceOnUse">
                <path d="M3 0 L0 0 0 3" fill="none" stroke="var(--border)" strokeWidth="0.15" />
              </pattern>
            </defs>
            <rect x={mouth.x} y={mouth.y} width={mouth.w} height={ground - mouth.y} fill="url(#gf-net)" />
            {[1, 2].map((i) => (
              <g key={i} stroke="var(--muted-foreground)" strokeOpacity={0.35} strokeWidth={0.25} strokeDasharray="1 1">
                <line x1={mouth.x + (mouth.w / 3) * i} y1={mouth.y} x2={mouth.x + (mouth.w / 3) * i} y2={ground} />
                <line x1={mouth.x} y1={mouth.y + (mouth.h / 3) * i} x2={mouth.x + mouth.w} y2={mouth.y + (mouth.h / 3) * i} />
              </g>
            ))}
            <g fill="var(--foreground)" fillOpacity={0.75}>
              <rect x={mouth.x - post} y={mouth.y - post} width={mouth.w + 2 * post} height={post} rx={0.4} />
              <rect x={mouth.x - post} y={mouth.y - post} width={post} height={ground - mouth.y + post} rx={0.4} />
              <rect x={mouth.x + mouth.w} y={mouth.y - post} width={post} height={ground - mouth.y + post} rx={0.4} />
            </g>
            <rect x={0} y={ground} width={G.width} height={0.8} fill="var(--muted-foreground)" />
            {d.shots.map((s) => {
              const c = TONE[s.outcome];
              const on = active?.id === s.id;
              return (
                <circle
                  key={s.id}
                  cx={s.cx}
                  cy={s.cy}
                  r={s.r}
                  fill={s.outcome === "goal" ? c : "transparent"}
                  fillOpacity={s.outcome === "goal" ? 0.85 : 1}
                  stroke={c}
                  strokeWidth={on ? 0.9 : 0.45}
                  strokeDasharray={s.outcome === "off_target" ? "0.9 0.6" : undefined}
                  className="cursor-pointer transition-[stroke-width]"
                  onMouseEnter={() => setActive(s)}
                  onMouseLeave={() => setActive(null)}
                  onClick={() => { setActive(s); onOpenShot?.(s); }}
                >
                  <title>{`${LABEL[s.outcome]} · ${s.xgKnown === false ? "xG n/a (keeper save)" : `${s.xg.toFixed(2)} xG`}`}</title>
                </circle>
              );
            })}
          </svg>

          {active && (
            <div className="pointer-events-none absolute right-2 top-2 rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
              <div className="font-semibold">
                {(active.matchId && matchLabel?.get(active.matchId)) ||
                  (active.playerId && roster?.get(active.playerId)?.full_name) ||
                  (faced ? "Opponent shot" : "Unassigned")}{" "}
                · {active.minute}'
              </div>
              <div className="text-muted-foreground">
                {LABEL[active.outcome]}{active.penalty ? " (penalty)" : ""} · {active.xgKnown === false ? "xG n/a (shot origin not tagged)" : `${active.xg.toFixed(2)} xG`}
              </div>
              <div className="text-muted-foreground">
                {GOAL_PLACEMENT_LABEL[active.placement]}
                {active.bodyPart && active.bodyPart !== "unknown" ? ` · ${BODY_PART_LABEL[active.bodyPart] ?? active.bodyPart}` : ""}
              </div>
              {onOpenShot && active.clip && <div className="mt-1 font-medium text-primary">Click to watch the clip</div>}
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {(Object.keys(LABEL) as GoalFrameOutcome[]).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <svg width="14" height="14" viewBox="0 0 14 14">
                <circle cx="7" cy="7" r="5.5" fill={k === "goal" ? TONE[k] : "transparent"} stroke={TONE[k]} strokeWidth="1.5" strokeDasharray={k === "off_target" ? "2 1.5" : undefined} />
              </svg>
              {LABEL[k]}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <span>xG</span>
          <svg width="96" height="22" viewBox="0 0 48 11">
            {[0.05, 0.15, 0.35, 0.6].map((x, i) => (
              <circle key={x} cx={5 + i * 12} cy={5.5} r={xgRadius(x)} fill="none" stroke="currentColor" strokeWidth="0.5" />
            ))}
          </svg>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        {Object.keys(d.byBodyPart).length > 0 && <span className="font-medium text-foreground">Body part:</span>}
        {Object.entries(d.byBodyPart).map(([k, n]) => (
          <span key={k} className="rounded-full border px-2 py-0.5">
            {BODY_PART_LABEL[k] ?? k}: <span className="font-semibold text-foreground">{n}</span>
          </span>
        ))}
      </div>

      <p className="mt-3 text-[11px] text-muted-foreground">
        Seen from the shooter. Placement is the tagged zone; a bubble's spot inside its zone is spread for readability.
        {d.untagged > 0 && ` ${d.untagged} shot${d.untagged === 1 ? "" : "s"} without a tagged placement are not shown.`}
      </p>
    </section>
  );
}
