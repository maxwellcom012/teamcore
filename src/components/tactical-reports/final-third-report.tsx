// Final Third & Finishing report view. Presentation only: every number comes
// from the final-third engine (canonical shots/xG/sequences); the AI text only explains it.
import { Crosshair } from "lucide-react";
import type { generateFinalThirdReview } from "@/lib/final-third-review.functions";
import { ORIGIN_LABEL, ZONE_LABEL } from "@/lib/final-third-review/engine";
import { BODY_PART_LABEL } from "@/lib/matches/goal-frame";
import { FullPitch } from "@/components/tactical-reports/full-pitch";
import { AttackHalfPitch, ShotLegend } from "@/components/tactical-reports/attack-half-pitch";
import { VizGoalFace } from "@/components/matches/maps/center/viz-goal-face";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type R = Awaited<ReturnType<typeof generateFinalThirdReview>>;
const n = (v: number | null | undefined, suf = "") => (v == null ? "n/a" : `${v}${suf}`);
const pct = (v: number | null | undefined) => (v == null ? undefined : `${Math.round(v)}%`);
const pl = (v: number, w: string) => `${v} ${w}${v === 1 ? "" : "s"}`;
const signed = (v: number | null) => (v == null ? "n/a" : `${v > 0 ? "+" : ""}${v.toFixed(2)}`);

function Kpi({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function BarRow({ label, value, max, right }: { label: string; value: number; max: number; right: string }) {
  return (
    <div className="text-sm">
      <div className="flex justify-between gap-2"><span>{label}</span><span className="tabular-nums text-muted-foreground">{right}</span></div>
      <div className="h-2 rounded bg-muted overflow-hidden"><div className="h-full bg-primary" style={{ width: `${(value / Math.max(1, max)) * 100}%` }} /></div>
    </div>
  );
}

function FunnelStep({ label, value, conv }: { label: string; value: number; conv?: string }) {
  return (
    <div className="flex-1 min-w-[90px] rounded-lg border bg-card p-3 text-center">
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
      {conv && <div className="text-xs font-medium text-primary mt-1">{conv}</div>}
    </div>
  );
}

export function FinalThirdReportView({ r }: { r: R }) {
  const b = r.breakdown;
  const k = b.kpis;
  const name = (id: string | null) => (id ? r.names[id] ?? "Unknown player" : "—");
  const story = (id: string) => r.narrative?.goalStories.find((g) => g.shotId === id)?.story;
  const maxOrigin = Math.max(1, ...b.origins.map((o) => o.shots));
  const maxWin = Math.max(1, ...b.byWindow.map((w) => w.shots));
  const roster = new Map(Object.entries(r.names).map(([id, full_name]) => [id, { full_name }]));
  const located = b.shots.filter((s) => s.x != null);
  const f = b.funnel;

  return (
    <article className="space-y-6 break-before-page">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2"><Crosshair className="h-5 w-5 text-primary" /> {r.narrative?.headline ?? "Final third & finishing"}</h2>
        <p className="text-sm text-muted-foreground">{Object.values(r.matchLabels).join(" · ")}</p>
      </div>
      {r.aiError && <p className="text-sm text-destructive print:hidden">AI explanation unavailable: {r.aiError}. Data sections below are complete.</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        <Kpi label="Shots" value={k.shots} sub={`${k.shotsPerMatch} per match`} />
        <Kpi label="On target" value={k.onTarget} sub={`${pct(k.onTargetShare) ?? "n/a"} of shots`} />
        <Kpi label="Goals" value={k.goals} sub={`${pct(k.shotConversion) ?? "n/a"} conversion`} />
        <Kpi label="xG" value={n(k.xg)} sub={`non-penalty ${n(k.npxg)}`} />
        <Kpi label="Goals − xG" value={signed(k.goalsMinusXg)} sub={`xG per shot ${n(k.xgPerShot)}`} />
        <Kpi label="High-quality chances" value={k.bigChances} sub={`${k.bigChancesScored} scored · xG ≥ 0.30`} />
        <Kpi label="Touches in the box" value={k.boxTouches} />
        <Kpi label="Crosses" value={k.crosses} sub={`${pct(k.crossAccuracy) ?? "n/a"} completed`} />
      </div>

      {r.narrative && (
        <Card>
          <CardHeader><CardTitle className="text-base">Analyst summary</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm leading-relaxed">
            {r.narrative.summary.map((p, i) => <p key={i}>{p}</p>)}
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="font-semibold text-primary mb-1">Positives</h3>
                <ul className="list-disc pl-5 space-y-1">{r.narrative.strengths.map((s, i) => <li key={i}><span className="font-medium">{s.title}:</span> {s.evidence}</li>)}</ul>
              </div>
              <div>
                <h3 className="font-semibold text-destructive mb-1">Negatives</h3>
                <ul className="list-disc pl-5 space-y-1">{r.narrative.weaknesses.map((s, i) => <li key={i}><span className="font-medium">{s.title}:</span> {s.evidence}</li>)}</ul>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="break-inside-avoid">
        <CardHeader><CardTitle className="text-base">From final-third entry to goal</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <FunnelStep label="Possessions" value={f.sequences} />
            <FunnelStep label="Reached final third" value={f.finalThirdEntries} />
            <FunnelStep label="Reached the box" value={f.boxEntries} conv={f.boxEntryToShot != null ? `${pct(f.boxEntryToShot)} → shot` : undefined} />
            <FunnelStep label="Ended in a shot" value={f.shotProducing} conv={f.finalThirdToShot != null ? `${pct(f.finalThirdToShot)} of final-third entries` : undefined} />
            <FunnelStep label="Ended in a goal" value={f.goalProducing} />
          </div>
          <p className="text-xs text-muted-foreground">Possessions from the shared sequence engine. A final-third entry is progress, not a chance.{f.shotProducing > k.shots ? " Possession counts follow tagged shot rows, so a shot and its separately tagged goal can fall in two possessions; the shot total above is de-duplicated." : ""} Final-third passing: {k.finalThirdPasses} passes, {pct(k.finalThirdPassAccuracy) ?? "n/a"} completed.</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="break-inside-avoid lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Our shots — location, result & quality</CardTitle></CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2 items-start">
            <div className="space-y-2">
              <AttackHalfPitch title="Shot map" shots={located.map((s) => ({ id: s.id, x: s.x!, y: s.y!, xg: s.xg, outcome: s.result }))} />
              <ShotLegend />
            </div>
            <div className="space-y-2">
              {b.zones.map((z) => <BarRow key={z.key} label={ZONE_LABEL[z.key]} value={z.shots} max={k.shots} right={`${pl(z.shots, "shot")} · ${pl(z.goals, "goal")} · xG ${n(z.xg)}`} />)}
              <div className="pt-2 text-xs font-semibold">By body part</div>
              {b.bodyParts.map((z) => <BarRow key={z.key} label={BODY_PART_LABEL[z.key] ?? z.key} value={z.shots} max={k.shots} right={`${z.shots} · ${pl(z.goals, "goal")}`} />)}
              {(k.unlocatedShots > 0 || k.unknownResult > 0) && <p className="text-xs text-muted-foreground pt-1">{k.unlocatedShots} shots without a location · {k.unknownResult} without a tagged result.</p>}
            </div>
          </CardContent>
        </Card>

        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">How our shots were created</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {b.origins.map((o) => <BarRow key={o.key} label={o.label} value={o.shots} max={maxOrigin} right={`${pl(o.shots, "shot")} · ${pl(o.goals, "goal")} · xG ${n(o.xg)}`} />)}
            {!b.origins.length && <p className="text-sm text-muted-foreground">No shots tagged.</p>}
            <p className="text-xs text-muted-foreground pt-1">Set pieces from the tagged set-piece field (or a corner/free kick in the 15 s before). Open play uses the last own action tagged in the 10 s before the shot — tagged order, not an assist. Set pieces: {k.setPieceShots} shots, {k.setPieceGoals} goals.</p>
            <div className="pt-3">
              <div className="text-xs font-semibold mb-1">When we shot (match minute)</div>
              <div className="flex items-end gap-2 h-24">
                {b.byWindow.map((w) => (
                  <div key={w.label} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-[10px] tabular-nums">{w.shots}</span>
                    <div className="w-full flex flex-col justify-end h-14">
                      <div className="w-full bg-primary/70 rounded-t relative" style={{ height: `${(w.shots / maxWin) * 100}%` }}>
                        {w.goals > 0 && <div className="absolute inset-x-0 bottom-0 bg-destructive rounded-t" style={{ height: `${(w.goals / Math.max(1, w.shots)) * 100}%` }} />}
                      </div>
                    </div>
                    <span className="text-[10px] text-muted-foreground">{w.label}</span>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground">Red = goals.</p>
            </div>
          </CardContent>
        </Card>

        <div className="break-inside-avoid">
          <VizGoalFace data={r.goalFrame} roster={roster} title="Goal frame — where our shots went" />
        </div>

        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Crosses</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 items-center">
            <FullPitch title="Cross deliveries" lines={b.crosses.lines.map((l) => ({ ...l, tone: l.ok ? "primary" : "danger" }))} />
            <div className="space-y-2 text-sm">
              <p><span className="font-semibold">From the left:</span> {b.crosses.left} — {b.crosses.leftOk} completed</p>
              <p><span className="font-semibold">From the right:</span> {b.crosses.right} — {b.crosses.rightOk} completed</p>
              {b.creation.map((c) => <p key={c.type} className="text-xs text-muted-foreground">{c.label}: {c.attempts} ({c.successful} completed, {c.fromFinalThird} from the final third)</p>)}
              <p className="text-xs text-muted-foreground">Blue completed, red not completed. Drawn exactly as tagged.</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {b.goals.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">How each goal was scored</CardTitle></CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            {b.goals.map((g) => {
              const shot = b.shots.find((s) => s.id === g.shotId);
              const lines = g.chain.filter((s) => s.side === "own" && s.x != null && s.y != null && s.x2 != null && s.y2 != null)
                .map((s) => ({ id: s.id, x1: s.x!, y1: s.y!, x2: s.x2!, y2: s.y2!, tone: "primary" as const }));
              const dots = [
                ...g.chain.filter((s) => s.x != null && (s.x2 == null || s.side !== "own")).map((s) => ({ id: `d${s.id}`, x: s.x!, y: s.y!, tone: s.side === "own" ? ("primary" as const) : ("muted" as const) })),
                ...(shot?.x != null ? [{ id: `g${shot.id}`, x: shot.x, y: shot.y!, tone: "danger" as const }] : []),
              ];
              return (
                <div key={g.shotId} className="space-y-2 break-inside-avoid">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">{r.matchLabels[g.matchId]} — {g.clock}</span>
                    <Badge>{ORIGIN_LABEL[g.origin]}</Badge>
                    {shot && <span className="text-xs text-muted-foreground">{name(shot.playerId)}{shot.xg != null ? ` · xG ${shot.xg}` : ""}{shot.distanceM != null ? ` · ${shot.distanceM}m` : ""}</span>}
                  </div>
                  <FullPitch title={`Goal at ${g.clock}`} lines={lines} dots={dots} />
                  {story(g.shotId) && <p className="text-sm">{story(g.shotId)}</p>}
                  <ol className="text-xs space-y-0.5">
                    {g.chain.map((s) => (
                      <li key={s.id} className={s.side === "opponent" ? "text-muted-foreground" : ""}>
                        <span className="tabular-nums">{s.clock}</span> {s.side === "own" ? "Us" : "Opp"} · {s.type.replace(/_/g, " ")}{s.success === false ? " (failed)" : ""}{s.side === "own" && s.playerId ? ` — ${name(s.playerId)}` : ""}
                      </li>
                    ))}
                    {!g.chain.length && <li className="text-muted-foreground">No events tagged in the 20 seconds before.</li>}
                  </ol>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {b.bigMissed.length > 0 && (
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">High-quality chances not scored (xG ≥ 0.30, no penalties)</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 items-start">
            <AttackHalfPitch title="Missed high-quality chances" shots={b.bigMissed.filter((s) => s.x != null).map((s, i) => ({ id: s.id, x: s.x!, y: s.y!, xg: s.xg, outcome: s.result, label: String(i + 1) }))} />
            <div className="text-xs space-y-1">
              {b.bigMissed.map((s, i) => (
                <div key={s.id} className="flex gap-2 border-b py-1">
                  <span className="font-bold w-5">{i + 1}</span>
                  <span className="w-24 truncate">{r.matchLabels[s.matchId]}</span>
                  <span className="tabular-nums w-12">{s.clock}</span>
                  <span className="flex-1">{name(s.playerId)} · {ORIGIN_LABEL[s.origin]}</span>
                  <span className="tabular-nums">xG {s.xg}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Finishing by player</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm [&_td]:px-1.5 [&_th]:px-1.5 [&_th]:align-bottom [&_td:first-child]:pl-0 [&_th:first-child]:pl-0">
              <thead className="text-muted-foreground text-xs"><tr className="text-left"><th className="py-1">Player</th><th className="text-right">Shots</th><th className="text-right">On target</th><th className="text-right">Goals</th><th className="text-right">xG</th><th className="text-right">G − xG</th><th className="text-right">Big ch. missed</th></tr></thead>
              <tbody>
                {b.finishers.slice(0, 12).map((p) => (
                  <tr key={p.playerId} className="border-t tabular-nums"><td className="py-1 font-medium">{name(p.playerId)}</td><td className="text-right">{p.shots}</td><td className="text-right">{p.onTarget}</td><td className="text-right">{p.goals}</td><td className="text-right">{n(p.xg)}</td><td className="text-right">{signed(p.goalsMinusXg)}</td><td className="text-right">{p.bigMissed}</td></tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Chance creation by player</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm [&_td]:px-1.5 [&_th]:px-1.5 [&_th]:align-bottom [&_td:first-child]:pl-0 [&_th:first-child]:pl-0">
              <thead className="text-muted-foreground text-xs"><tr className="text-left"><th className="py-1">Player</th><th className="text-right">Last action before a shot</th><th className="text-right">Key passes</th><th className="text-right">Through balls</th><th className="text-right">Crosses (completed)</th></tr></thead>
              <tbody>
                {b.creators.slice(0, 12).map((p) => (
                  <tr key={p.playerId} className="border-t tabular-nums"><td className="py-1 font-medium">{name(p.playerId)}</td><td className="text-right">{p.lastActionBeforeShot}</td><td className="text-right">{p.keyPasses}</td><td className="text-right">{p.throughBalls}</td><td className="text-right">{p.crosses} ({p.crossesCompleted})</td></tr>
                ))}
              </tbody>
            </table>
            {r.narrative?.individual.length ? (
              <ul className="mt-3 list-disc pl-5 text-sm space-y-1">{r.narrative.individual.map((i, x) => <li key={x}><span className="font-medium">{i.playerName}:</span> {i.note}</li>)}</ul>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </article>
  );
}
