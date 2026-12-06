// Set-piece threat — presentation only; data from analyseSetPieceThreat().
import { useMemo, useState } from "react";
import type { SetPieceThreat } from "@/lib/team-game-flow";
import type { DeliveryPoint } from "@/lib/team-set-pieces";
import { cornerDeliveryZones, CORNER_ZONES } from "@/lib/team-set-pieces/corner-zones";
import { Empty, PitchFrame, Stat, fmt, px, py } from "@/components/team-passing/passing-primitives";
import { useMultiMatchClip } from "@/components/matches/maps/video/multi-match-clip-provider";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

type Phase = "all" | "corner" | "free_kick";

export function SetPieceShotMap({ data, name }: { data: SetPieceThreat; name: (id: string) => string }) {
  const clips = useMultiMatchClip();
  const [phase, setPhase] = useState<Phase>("all");
  const shots = data.shots.filter((s) => phase === "all" || s.phase === phase);
  const goals = shots.filter((s) => s.goal).length;
  const headers = shots.filter((s) => s.header).length;
  const xg = shots.reduce((a, s) => a + (s.xg ?? 0), 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1">
        {([["all", "All"], ["corner", "From corners"], ["free_kick", "From free kicks"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setPhase(k)}
            className={`rounded-md px-3 py-1 text-xs font-medium ${phase === k ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{l}</button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        <Stat label="Shots" value={fmt(shots.length)} />
        <Stat label="Goals" value={fmt(goals)} />
        <Stat label="Headers" value={fmt(headers)} />
        <Stat label="xG" value={fmt(xg, 2)} />
      </div>
      {shots.length === 0 ? <Empty>No located set-piece shot in this scope.</Empty> : (
        <PitchFrame>
          {shots.map((s) => {
            const r = 1.2 + Math.sqrt(s.xg ?? 0.03) * 4;
            const color = s.goal ? "#22c55e" : "#38bdf8";
            const open = () => { if (clips) clips.openClip(s.matchId, s.clip as unknown as OverlayEvent); };
            const title = `${s.playerId ? name(s.playerId) : "Unknown player"} · ${s.minute ?? "?"}' · ${s.goal ? "Goal" : "Shot"} · ${s.header ? "Header" : "Foot"} · ${s.xg == null ? "xG —" : `${s.xg.toFixed(2)} xG`}${clips ? " · Click to watch" : ""}`;
            return s.header ? (
              <rect key={s.id} x={px(s.x) - r} y={py(s.y) - r} width={r * 2} height={r * 2} rotate={45}
                fill={color} fillOpacity={s.goal ? 0.9 : 0.45} stroke={color} strokeWidth={0.4}
                transform={`rotate(45 ${px(s.x)} ${py(s.y)})`} className="cursor-pointer" onClick={open}><title>{title}</title></rect>
            ) : (
              <circle key={s.id} cx={px(s.x)} cy={py(s.y)} r={r} fill={color} fillOpacity={s.goal ? 0.9 : 0.45}
                stroke={color} strokeWidth={0.4} className="cursor-pointer" onClick={open}><title>{title}</title></circle>
            );
          })}
        </PitchFrame>
      )}
      <p className="text-[11px] text-muted-foreground">
        Shots within 10 seconds of our corner or free kick, or tagged with that phase. Circle: foot · diamond: header · green: goal · size: xG. Click a shot to watch it.
        {data.shotsWithoutLocation > 0 ? ` ${data.shotsWithoutLocation} without a location are not drawn.` : ""}
      </p>
    </div>
  );
}

export function SetPieceGoalsAgainst({ data, corners, matchLabel }: {
  data: SetPieceThreat; corners: readonly DeliveryPoint[]; matchLabel: Map<string, string>;
}) {
  const clips = useMultiMatchClip();
  const zones = useMemo(() => cornerDeliveryZones(corners, true), [corners]);
  const zoneOf = new Map(zones.classified.map((c) => [c.id, c.zone]));
  const goalDeliveries = new Set(data.goalsAgainst.map((g) => g.deliveryId).filter(Boolean));
  const label = (k: string | undefined) => CORNER_ZONES.find((z) => z.key === k)?.label ?? "Target not tagged";
  const rows = CORNER_ZONES.map((z) => {
    const inZone = zones.classified.filter((c) => c.zone === z.key);
    return { ...z, count: inZone.length, goals: inZone.filter((c) => goalDeliveries.has(c.id)).length };
  }).filter((r) => r.count > 0);
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-medium">Corners against us by landing zone</div>
        {rows.length === 0 ? <Empty>No opponent corner carries a tagged target.</Empty> : rows.map((r) => (
          <div key={r.key} className="text-xs">
            <div className="flex justify-between"><span>{r.label}</span>
              <span className="tabular-nums text-muted-foreground">{r.count} corners · <span className={r.goals ? "font-semibold text-destructive" : ""}>{r.goals} goals</span></span></div>
            <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="bg-sky-400" style={{ width: `${((r.count - r.goals) / max) * 100}%` }} />
              <div className="bg-destructive" style={{ width: `${(r.goals / max) * 100}%` }} />
            </div>
          </div>
        ))}
        {zones.noTarget > 0 ? <div className="text-[11px] text-muted-foreground">{zones.noTarget} corners against us have no tagged target.</div> : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-medium">Goals conceded from set pieces</div>
        {data.goalsAgainst.length === 0 ? <Empty>No conceded goal followed an opponent corner or free kick.</Empty> : data.goalsAgainst.map((g) => (
          <button key={g.id} type="button" disabled={!clips}
            onClick={() => clips?.openClip(g.matchId, g.clip as unknown as OverlayEvent)}
            className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-3 py-2 text-left text-xs hover:bg-muted">
            <span className="min-w-0">
              <span className="font-medium">{matchLabel.get(g.matchId) ?? "Match"} · {g.minute ?? "?"}'</span>
              <span className="block text-muted-foreground">
                {g.phase === "corner" ? "Corner" : "Free kick"}
                {g.deliveryId ? ` · ${label(zoneOf.get(g.deliveryId))} · ${g.secondsAfter}s after the delivery` : " · cause tagged on the goal"}
              </span>
            </span>
            <span className="shrink-0 text-primary">Watch ▶</span>
          </button>
        ))}
      </div>
    </div>
  );
}
