// Attacking free-kick map — presentation only. Deliveries are the canonical
// free_kick_for family points (taken free kicks); shot links and results come
// from analyseSetPieceThreat. Points arrive oriented (attack → x = 100).

import { useMemo, useState } from "react";
import { useMultiMatchClip } from "@/components/matches/maps/video/multi-match-clip-provider";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { DeliveryPoint } from "@/lib/team-set-pieces";
import type { SetPieceShotPoint } from "@/lib/team-game-flow/analysis";
import { Empty } from "@/components/team-passing/passing-primitives";

type Outcome = "goal" | "on_target" | "blocked" | "off_target" | "won" | "lost" | "unknown";
const OUTCOME: Record<Outcome, { label: string; color: string }> = {
  goal: { label: "Goal", color: "#facc15" },
  on_target: { label: "Shot on target", color: "#22c55e" },
  blocked: { label: "Shot blocked", color: "#f97316" },
  off_target: { label: "Shot off target", color: "#f43f5e" },
  won: { label: "Delivery won", color: "#38bdf8" },
  lost: { label: "Delivery lost", color: "#64748b" },
  unknown: { label: "Result not tagged", color: "#94a3b8" },
};
const SHOT_RANK: Record<SetPieceShotPoint["result"], number> = { goal: 4, on_target: 3, blocked: 2, off_target: 1, unknown: 0 };

type Filter = "all" | "box" | "shot" | "goal";
const inBox = (x: number, y: number) => x >= 83.5 && y >= 21 && y <= 79;

// Attacking half, goal on the right; 105 × 68 m proportions.
const X0 = 48;
const PX = (x: number) => (x - X0) * 1.05;
const PY = (y: number) => y * 0.68;
const W = PX(100);

export function FreeKickBoard({
  points, shots, name,
}: {
  points: readonly DeliveryPoint[];
  shots: readonly SetPieceShotPoint[];
  name: (id: string | null) => string;
}) {
  const clips = useMultiMatchClip();
  const [filter, setFilter] = useState<Filter>("all");
  const [taker, setTaker] = useState<string>("all");

  const rows = useMemo(() => {
    const byDelivery = new Map<string, SetPieceShotPoint>();
    for (const s of shots) {
      if (s.phase !== "free_kick" || !s.deliveryId) continue;
      const prev = byDelivery.get(s.deliveryId);
      if (!prev || SHOT_RANK[s.result] > SHOT_RANK[prev.result]) byDelivery.set(s.deliveryId, s);
    }
    return points
      .filter((p) => p.eventType === "free_kick")
      .map((p) => {
        const shot = byDelivery.get(p.id) ?? null;
        const outcome: Outcome = shot
          ? shot.result === "unknown" ? "unknown" : shot.result
          : p.won === true ? "won" : p.won === false ? "lost" : "unknown";
        const box = p.endX != null && p.endY != null && inBox(p.endX, p.endY);
        return { p, shot, outcome, box };
      });
  }, [points, shots]);

  const takers = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.p.playerId) m.set(r.p.playerId, (m.get(r.p.playerId) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);

  if (rows.length === 0) return <Empty>No taken free kick in this scope.</Empty>;

  const scoped = rows.filter((r) => taker === "all" || r.p.playerId === taker);
  const pass = (r: (typeof rows)[number]) =>
    filter === "all" ? true : filter === "box" ? r.box : filter === "shot" ? r.shot != null : r.outcome === "goal";
  const visible = scoped.filter(pass).filter((r) => r.p.x >= X0 - 0.01 || (r.p.endX ?? 0) >= X0);
  const hidden = scoped.filter(pass).length - visible.length;
  const order = (o: Outcome) => (o === "goal" ? 5 : o === "on_target" ? 4 : o === "blocked" || o === "off_target" ? 3 : o === "won" ? 2 : 1);
  visible.sort((a, b) => order(a.outcome) - order(b.outcome));

  const counts = {
    all: scoped.length,
    box: scoped.filter((r) => r.box).length,
    shot: scoped.filter((r) => r.shot).length,
    goal: scoped.filter((r) => r.outcome === "goal").length,
  };
  const open = (matchId: string, clip: unknown) => { if (clips && clip) clips.openClip(matchId, clip as OverlayEvent); };
  const clampX = (x: number) => PX(Math.max(X0, x));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {([["all", "All"], ["box", "Into the box"], ["shot", "Led to a shot"], ["goal", "Led to a goal"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${filter === k ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"}`}>
            {l} ({counts[k]})
          </button>
        ))}
        <select aria-label="Free-kick taker" value={taker} onChange={(e) => setTaker(e.target.value)}
          className="ml-auto rounded-md border border-border bg-background px-2 py-1 text-xs">
          <option value="all">All takers</option>
          {takers.map(([id, n]) => <option key={id} value={id}>{name(id)} ({n})</option>)}
        </select>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-[620px] overflow-hidden rounded-xl bg-[#0f1a17] p-2 shadow-inner">
        <svg viewBox={`-3 -3 ${W + 7} ${68 * 0.68 + 6}`} className="h-auto w-full" role="img" aria-label="Attacking free-kick map, goal on the right">
          <defs>
            {(Object.keys(OUTCOME) as Outcome[]).map((k) => (
              <marker key={k} id={`fk-a-${k}`} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="4" markerHeight="4" orient="auto">
                <path d="M0,1 L7,4 L0,7 z" fill={OUTCOME[k].color} />
              </marker>
            ))}
          </defs>
          <g fill="none" stroke="#e2e8f0" strokeOpacity={0.35} strokeWidth={0.3}>
            <rect x={0} y={0} width={W} height={PY(100)} />
            <rect x={PX(83.5)} y={PY(21)} width={W - PX(83.5)} height={PY(79) - PY(21)} />
            <rect x={PX(94.5)} y={PY(36.8)} width={W - PX(94.5)} height={PY(63.2) - PY(36.8)} />
            <path d={`M ${PX(83.5)} ${PY(40)} A 9.15 9.15 0 0 0 ${PX(83.5)} ${PY(60)}`} />
            <line x1={0.15} y1={0} x2={0.15} y2={PY(100)} />
          </g>
          <rect x={W} y={PY(44.6)} width={1.5} height={PY(55.4) - PY(44.6)} fill="#e2e8f0" opacity={0.85} />
          {visible.map(({ p, shot, outcome }) => {
            const c = OUTCOME[outcome].color;
            const sx = clampX(p.x), sy = PY(p.y);
            const ex = p.endX != null && p.endY != null ? clampX(p.endX) : null;
            const ey = p.endY != null ? PY(p.endY) : null;
            const label = `${p.minute ?? "?"}' · ${name(p.playerId)} · ${OUTCOME[outcome].label}${shot?.xg != null ? ` · ${shot.xg.toFixed(2)} xG` : ""} · Click to watch`;
            return (
              <g key={p.id} className="cursor-pointer" data-testid="free-kick-delivery" onClick={() => open(p.matchId, shot?.clip ?? p.clip)}>
                <title>{label}</title>
                {ex != null && ey != null ? (
                  <>
                    <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="transparent" strokeWidth={3.5} />
                    <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={c} strokeWidth={0.28} markerEnd={`url(#fk-a-${outcome})`} strokeDasharray={outcome === "unknown" ? "1 0.8" : undefined} opacity={outcome === "lost" || outcome === "unknown" ? 0.45 : 0.95} pointerEvents="none" />
                  </>
                ) : null}
                <circle cx={sx} cy={sy} r={2.2} fill="transparent" />
                <circle cx={sx} cy={sy} r={0.55} fill="#0f1a17" stroke={c} strokeWidth={0.25} pointerEvents="none" />
                {shot && shot.x >= X0 ? (
                  <>
                    {ex != null && ey != null ? <line x1={ex} y1={ey} x2={PX(shot.x)} y2={PY(shot.y)} stroke={c} strokeWidth={0.25} strokeDasharray="0.6 0.6" pointerEvents="none" /> : null}
                    <circle cx={PX(shot.x)} cy={PY(shot.y)} r={0.5 + (shot.xg ?? 0.05) * 2.5} fill={c} fillOpacity={0.85} stroke="#0f1a17" strokeWidth={0.25} />
                  </>
                ) : null}
              </g>
            );
          })}
        </svg>
        <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 pt-2 text-[10px] text-white/70">
          {(Object.keys(OUTCOME) as Outcome[]).map((k) => (
            <span key={k} className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: OUTCOME[k].color }} />{OUTCOME[k].label}
            </span>
          ))}
          <span>Ring = where it was taken · arrow = tagged target · filled dot = shot (size = xG)</span>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        {(Object.keys(OUTCOME) as Outcome[]).map((k) => {
          const n = scoped.filter((r) => r.outcome === k).length;
          if (n === 0) return null;
          return (
            <div key={k} className="rounded-lg border border-border/60 p-2 text-xs">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: OUTCOME[k].color }} />
                  <span className="truncate">{OUTCOME[k].label}</span>
                </span>
                <span className="tabular-nums text-muted-foreground">{n} · {((n / scoped.length) * 100).toFixed(0)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full" style={{ width: `${(n / scoped.length) * 100}%`, backgroundColor: OUTCOME[k].color }} />
              </div>
            </div>
          );
        })}
      </div>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Shots are linked when we shot within 10 seconds of the free kick in the same half. Free kicks without a tagged target show only where they were taken.
        {hidden > 0 ? ` ${hidden} free kicks taken in our own half are not drawn.` : ""}
      </p>
    </div>
  );
}
