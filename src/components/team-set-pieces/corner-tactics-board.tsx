import { useMultiMatchClip } from "@/components/matches/maps/video/multi-match-clip-provider";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
// Attacking corner tactics board — presentation only. Every number comes from
// @/lib/team-set-pieces/corner-tactics; points arrive oriented (attack → x=100).

import { useMemo, useState } from "react";
import type { DeliveryPoint } from "@/lib/team-set-pieces";
import {
  analyseCornerTactics,
  type CornerSide,
  type TacticalZone,
} from "@/lib/team-set-pieces/corner-tactics";
import { Empty } from "@/components/team-passing/passing-primitives";

const ZONE_COLOR: Record<TacticalZone, string> = {
  front: "#38bdf8",
  centre: "#f43f5e",
  back: "#a78bfa",
  edge: "#22c55e",
  short: "#f59e0b",
  other: "#94a3b8",
};

// Vertical attacking-end view, goal at the top, metres-true proportions.
const X0 = 62;
const SX = (y: number) => y * 0.68;
const SY = (x: number) => (100 - x) * 1.05;
const H = SY(X0);

function curve(c: { x: number; y: number; endX: number; endY: number }) {
  const x1 = SX(c.y), y1 = SY(c.x), x2 = SX(c.endY), y2 = SY(c.endX);
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const dx = x2 - x1, dy = y2 - y1;
  const bend = 0.18;
  return `M ${x1} ${y1} Q ${mx - dy * bend} ${my + dx * bend} ${x2} ${y2}`;
}

export function CornerTacticsBoard({ points }: { points: readonly DeliveryPoint[] }) {
  const clips = useMultiMatchClip();
  const byId = new Map(points.map((p) => [p.id, p]));
  const open = (id: string) => { const p = byId.get(id); if (clips && p?.clip) clips.openClip(p.matchId, p.clip as unknown as OverlayEvent); };
  const [side, setSide] = useState<CornerSide | "all">("all");
  const [focus, setFocus] = useState<TacticalZone | null>(null);
  const data = useMemo(() => analyseCornerTactics(points, side), [points, side]);
  const allSides = useMemo(() => analyseCornerTactics(points).bySide, [points]);

  if (points.length === 0) return <Empty>No attacking corner in this scope.</Empty>;

  const shown = data.zones.filter((z) => z.count > 0);
  // Isolate the chosen zone; lost/untagged first so won deliveries sit on top.
  const rank = (w: boolean | null) => (w === true ? 2 : w === null ? 1 : 0);
  const visible = data.corners
    .filter((c) => !focus || c.zone === focus)
    .sort((p, q) => rank(p.won) - rank(q.won));
  const focusSummary = focus ? data.zones.find((z) => z.key === focus) ?? null : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {([["all", `All (${allSides.left + allSides.right})`], ["left", `Left corners (${allSides.left})`], ["right", `Right corners (${allSides.right})`]] as const).map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSide(k)}
            aria-pressed={side === k}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${side === k ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"}`}
          >
            {l}
          </button>
        ))}
        {focus ? (
          <button type="button" onClick={() => setFocus(null)} className="ml-auto text-xs text-muted-foreground underline">
            Show all zones
          </button>
        ) : null}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-xl bg-[#0f1a17] p-2 shadow-inner">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-2 text-[11px] text-white/80">
            <span className="font-semibold text-white">{focusSummary ? focusSummary.label : "All zones"}</span>
            <span className="tabular-nums">{visible.length} shown</span>
            {focusSummary ? (
              <span className="tabular-nums">
                {focusSummary.won} won · {focusSummary.lost} lost{focusSummary.winRate == null ? "" : ` · ${focusSummary.winRate.toFixed(0)}%`}
              </span>
            ) : null}
          </div>
          {data.corners.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-white/60">
              No corner on this side carries a tagged delivery target.
            </div>
          ) : (
            <svg viewBox={`-2 -4 72 ${H + 6}`} className="h-auto w-full" role="img" aria-label="Corner delivery map, goal at the top">
              <defs>
                <filter id="ct-glow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="0.6" result="b" />
                  <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
                </filter>
                {(Object.keys(ZONE_COLOR) as TacticalZone[]).map((k) => (
                  <marker key={k} id={`ct-a-${k}`} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="3.2" markerHeight="3.2" orient="auto">
                    <path d="M0,1 L7,4 L0,7 z" fill={ZONE_COLOR[k]} />
                  </marker>
                ))}
              </defs>
              <rect x={-2} y={-4} width={72} height={H + 6} fill="#0f1a17" />
              <g fill="none" stroke="#e2e8f0" strokeOpacity={0.35} strokeWidth={0.3}>
                <rect x={0} y={0} width={68} height={H} />
                <rect x={SX(21.1)} y={0} width={SX(78.9) - SX(21.1)} height={SY(83)} />
                <rect x={SX(36.8)} y={0} width={SX(63.2) - SX(36.8)} height={SY(94.5)} />
                <path d={`M ${SX(40)} ${SY(83)} A 9.15 9.15 0 0 0 ${SX(60)} ${SY(83)}`} />
                <circle cx={34} cy={SY(88.5)} r={0.35} fill="#e2e8f0" />
              </g>
              <rect x={SX(44.6)} y={-1.6} width={SX(55.4) - SX(44.6)} height={1.6} fill="#e2e8f0" opacity={0.85} />
              {focus ? (
                <g pointerEvents="none">
                  {visible.map((c) => (
                    <circle key={`h-${c.id}`} cx={SX(c.endY)} cy={SY(c.endX)} r={3.2} fill={ZONE_COLOR[c.zone]} opacity={0.14} />
                  ))}
                </g>
              ) : null}
              {visible.map((c) => (
                <g key={c.id} opacity={c.won === false ? 0.55 : 1} className="cursor-pointer" onClick={() => open(c.id)} data-testid="corner-delivery">
                  <title>{`${c.minute ?? "?"}' · ${c.won === true ? "Won" : c.won === false ? "Lost" : "Result not tagged"} · Click to watch`}</title>
                  <path d={curve(c)} fill="none" stroke="transparent" strokeWidth={3.5} pointerEvents="stroke" />
                  <path d={curve(c)} fill="none" stroke={ZONE_COLOR[c.zone]} strokeWidth={0.45} markerEnd={`url(#ct-a-${c.zone})`} filter={c.won === true ? "url(#ct-glow)" : undefined} strokeDasharray={c.won === null ? "1 0.8" : undefined} pointerEvents="none" />
                  <circle cx={SX(c.endY)} cy={SY(c.endX)} r={2.4} fill="transparent" />
                  <circle cx={SX(c.endY)} cy={SY(c.endX)} r={0.9} fill={c.won === true ? ZONE_COLOR[c.zone] : "#0f1a17"} stroke={ZONE_COLOR[c.zone]} strokeWidth={0.35} pointerEvents="none" />
                </g>
              ))}
            </svg>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 pt-2 text-[10px] text-white/60">
            <span>Solid glowing line: won</span>
            <span>Faded: lost</span>
            <span>Dashed: result not tagged</span>
            <span>Click a delivery to watch it</span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-[11px] text-muted-foreground">Click a zone to show only its deliveries.</p>
          {shown.length === 0 ? <Empty>No tagged delivery target on this side.</Empty> : null}
          {shown.map((z) => {
            const decided = z.won + z.lost;
            return (
              <button
                key={z.key}
                type="button"
                onClick={() => setFocus(focus === z.key ? null : z.key)}
                aria-pressed={focus === z.key}
                className={`rounded-lg border p-2.5 text-left transition-colors ${focus === z.key ? "border-foreground/60 bg-muted/60" : "border-border/60 hover:bg-muted/40"}`}
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-xs">
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: ZONE_COLOR[z.key] }} />
                    <span className="truncate">{z.label}</span>
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {z.count} deliveries{z.winRate == null ? "" : ` · ${z.winRate.toFixed(0)}% won`}
                  </span>
                </div>
                <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-muted">
                  {decided > 0 ? (
                    <>
                      <div style={{ width: `${(z.won / z.count) * 100}%`, backgroundColor: "#22c55e" }} />
                      <div style={{ width: `${(z.lost / z.count) * 100}%`, backgroundColor: "#ef4444" }} />
                    </>
                  ) : null}
                </div>
                <div className="mt-1 text-[10px] text-muted-foreground">
                  Won {z.won} · Lost {z.lost}{z.count - decided > 0 ? ` · Not tagged ${z.count - decided}` : ""}
                </div>
              </button>
            );
          })}
          <p className="text-[11px] text-muted-foreground">
            Zones come from the tagged delivery target only (front = near post of the side taken from).
            {data.noTarget > 0 ? ` ${data.noTarget} corners without a target are counted here and not drawn.` : ""}
            {" "}Won/Lost is the corner's tagged result (first contact or kept the ball). Second balls appear once they are tagged.
          </p>
        </div>
      </div>
    </div>
  );
}
