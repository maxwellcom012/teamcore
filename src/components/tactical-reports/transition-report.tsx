// Counter-attacks & Transitions report view. Presentation only: every number
// comes from the transition-review engine (canonical transitions + Defending
// possession-loss path); the AI text only explains it.
import { Zap } from "lucide-react";
import type { generateTransitionReview } from "@/lib/transition-review.functions";
import type { LossTone, RegainTone } from "@/lib/transition-review/engine";
import { FullPitch, pitchX, pitchY } from "@/components/tactical-reports/full-pitch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type R = Awaited<ReturnType<typeof generateTransitionReview>>;
const pct = (v: number | null | undefined) => (v == null ? "n/a" : `${Math.round(v)}%`);
const pl = (v: number, w: string) => `${v} ${w}${v === 1 ? "" : "s"}`;

const REGAIN_COLOR: Record<RegainTone, string> = { goal: "var(--shot-goal)", shot: "var(--map-info)", final_third: "var(--map-positive)", none: "var(--muted-foreground)" };
const REGAIN_LABEL: Record<RegainTone, string> = { goal: "Led to a goal", shot: "Led to a shot", final_third: "Reached final third", none: "Did not reach final third" };
const LOSS_COLOR: Record<LossTone, string> = { goal_conceded: "var(--destructive)", ball_recovered: "var(--map-positive)", defensive_action_only: "var(--shot-blocked)", not_tagged: "var(--muted-foreground)" };
const LOSS_LABEL: Record<LossTone, string> = { goal_conceded: "Goal conceded", ball_recovered: "Ball recovered", defensive_action_only: "Defensive action only", not_tagged: "Nothing tagged after" };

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
function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {items.map(([c, l]) => <span key={l} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{l}</span>)}
    </div>
  );
}
function Step({ label, value, conv }: { label: string; value: number; conv?: string }) {
  return (
    <div className="flex-1 min-w-[90px] rounded-lg border bg-card p-3 text-center">
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
      {conv && <div className="text-xs font-medium text-primary mt-1">{conv}</div>}
    </div>
  );
}

export function TransitionReportView({ r }: { r: R }) {
  const b = r.breakdown;
  const k = b.kpis;
  const f = b.attacking.funnel;
  const name = (id: string | null) => (id ? r.names[id] ?? "Unknown player" : "—");
  const ml = (id: string | null) => (id ? r.matchLabels[id] ?? "" : "");
  const maxSrc = Math.max(1, ...b.attacking.bySource.map((x) => x.count));
  const maxReason = Math.max(1, ...b.defensive.byReason.map((x) => x.count));
  const order: RegainTone[] = ["none", "final_third", "shot", "goal"];
  const regainPts = [...b.attacking.regainPoints].sort((a, c) => order.indexOf(a.tone) - order.indexOf(c.tone));
  const lossOrder: LossTone[] = ["not_tagged", "defensive_action_only", "ball_recovered", "goal_conceded"];
  const lossPts = [...b.defensive.lossPoints].sort((a, c) => lossOrder.indexOf(a.tone) - lossOrder.indexOf(c.tone));
  const arrows = b.attacking.dangerous.filter((d) => d.start && d.end);

  return (
    <article className="space-y-6 report-section">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2"><Zap className="h-5 w-5 text-primary" /> {r.narrative?.headline ?? "Counter-attacks & transitions"}</h2>
        <p className="text-sm text-muted-foreground">{Object.values(r.matchLabels).join(" · ")}</p>
      </div>
      {r.aiError && <p className="text-sm text-destructive print:hidden">AI explanation unavailable: {r.aiError}. Data sections below are complete.</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        <Kpi label="Regains (attacking transitions)" value={k.regains} sub={k.regainsPerMatch != null ? `${k.regainsPerMatch} per match` : undefined} />
        <Kpi label="Reached final third" value={k.reachedFinalThird} sub={`${pct(k.toFinalThird)} of located`} />
        <Kpi label="Ended in a shot" value={k.withShot} sub={`${pct(k.toShot)} of regains`} />
        <Kpi label="Ended in a goal" value={k.withGoal} />
        <Kpi label="Fast attacks" value={k.fastAttacks} sub={`of ${k.fastKnown} with reliable timing`} />
        <Kpi label="Possessions lost" value={k.possessionsLost} sub={`${k.defensiveThirdLosses} in our defensive third`} />
        <Kpi label="Ball recovered after loss" value={k.recovered} sub={`${pct(k.recoveryRate)} of losses`} />
        <Kpi label="Goals conceded after a loss" value={k.concededAfterLoss} />
      </div>

      {r.narrative && (
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Analyst summary</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm leading-relaxed">
            {r.narrative.summary.map((p, i) => <p key={i}>{p}</p>)}
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="font-semibold text-primary mb-1">When we win the ball</h3>
                <ul className="list-disc pl-5 space-y-1">{r.narrative.attacking.map((s, i) => <li key={i}><span className="font-medium">{s.title}:</span> {s.evidence}</li>)}</ul>
              </div>
              <div>
                <h3 className="font-semibold text-destructive mb-1">When we lose the ball</h3>
                <ul className="list-disc pl-5 space-y-1">{r.narrative.defending.map((s, i) => <li key={i}><span className="font-medium">{s.title}:</span> {s.evidence}</li>)}</ul>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="break-inside-avoid">
        <CardHeader><CardTitle className="text-base">Counter-attacks: from regain to goal</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Step label="Regains" value={f.transitions} />
            <Step label="Reached final third" value={f.reachedFinalThird} conv={`${pct(f.toFinalThird)} of ${f.spatiallyMeasurable} located`} />
            <Step label="Reached the box" value={f.boxEntries} conv={pct(f.toBox)} />
            <Step label="Ended in a shot" value={f.withShot} conv={pct(f.toShot)} />
            <Step label="Shot on target" value={f.withShotOnTarget} conv={pct(f.toShotOnTarget)} />
            <Step label="Ended in a goal" value={f.withGoal} conv={pct(f.toGoal)} />
          </div>
          <p className="text-xs text-muted-foreground">A regain is a possession whose tagged start is an interception, tackle won, turnover won, save or claim (shared sequence engine). Final-third and box rates use only regains with tagged locations.</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Where we won the ball — and what followed</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <FullPitch title="Regain locations" thirds>
              {regainPts.map((p) => <circle key={p.id} cx={pitchX(p.x)} cy={pitchY(p.y)} r={p.tone === "none" ? 0.9 : 1.3} style={{ fill: REGAIN_COLOR[p.tone], fillOpacity: p.tone === "none" ? 0.45 : 0.95 }} className="stroke-background" strokeWidth={0.2} />)}
            </FullPitch>
            <Legend items={order.slice().reverse().map((t) => [REGAIN_COLOR[t], REGAIN_LABEL[t]])} />
          </CardContent>
        </Card>
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Regains by pitch third</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <table className="w-full text-sm [&_td]:px-1.5 [&_th]:px-1.5 [&_td:first-child]:pl-0 [&_th:first-child]:pl-0">
              <thead className="text-xs text-muted-foreground"><tr className="text-left"><th className="py-1">Won in</th><th className="text-right">Regains</th><th className="text-right">→ Final third</th><th className="text-right">→ Shot</th><th className="text-right">Goals</th></tr></thead>
              <tbody>
                {b.attacking.thirdConversion.map((t) => (
                  <tr key={t.third} className="border-t tabular-nums"><td className="py-1 font-medium">{t.label}</td><td className="text-right">{t.regains}</td><td className="text-right">{t.reachedFinalThird}</td><td className="text-right">{t.withShot} ({pct(t.toShot)})</td><td className="text-right">{t.goals}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="text-xs font-semibold pt-1">How we won it</div>
            {b.attacking.bySource.map((s) => <BarRow key={s.key} label={s.label} value={s.count} max={maxSrc} right={`${s.count} · ${pct(s.share)}`} />)}
            <div className="text-xs font-semibold pt-1">First action after winning it</div>
            <div className="flex flex-wrap gap-1.5">
              {b.attacking.byFirstAction.map((a) => <Badge key={a.key} variant="outline">{a.label}: {a.count}</Badge>)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="break-inside-avoid">
        <CardHeader><CardTitle className="text-base">Counter-attacks that ended in a shot ({b.attacking.dangerous.length})</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 items-start">
          <div className="space-y-2">
            <FullPitch title="Shot-producing counter-attacks" thirds>
              {arrows.map((d, i) => (
                <g key={d.sequenceId}>
                  <line x1={pitchX(d.start!.x)} y1={pitchY(d.start!.y)} x2={pitchX(d.end!.x)} y2={pitchY(d.end!.y)} strokeWidth={0.45} style={{ stroke: d.goals > 0 ? "var(--shot-goal)" : "var(--map-info)" }} markerEnd="url(#fp-arrow)" />
                  <circle cx={pitchX(d.start!.x)} cy={pitchY(d.start!.y)} r={1.4} style={{ fill: d.goals > 0 ? "var(--shot-goal)" : "var(--map-info)" }} />
                  <text x={pitchX(d.start!.x)} y={pitchY(d.start!.y) + 0.7} fontSize={1.8} textAnchor="middle" className="fill-background font-bold">{i + 1}</text>
                </g>
              ))}
            </FullPitch>
            <Legend items={[["var(--shot-goal)", "Goal"], ["var(--map-info)", "Shot, no goal"]]} />
            <p className="text-xs text-muted-foreground">Arrow = first to last tagged location of the possession.</p>
          </div>
          <div className="text-xs space-y-1">
            {b.attacking.dangerous.map((d, i) => (
              <div key={d.sequenceId} className="flex gap-2 border-b py-1 items-start">
                <span className="font-bold w-5">{d.start && d.end ? arrows.indexOf(d) + 1 || "–" : "–"}</span>
                <span className="w-28 truncate">{ml(d.matchId)}</span>
                <span className="tabular-nums w-11">{d.clock}</span>
                <span className="flex-1">{d.source} in {d.third.toLowerCase()} → {d.firstAction.toLowerCase()} ({name(d.firstPlayerId)}) · {pl(d.passes, "pass")}{d.fast === true ? " · fast" : ""}</span>
                <span className={`tabular-nums ${d.goals ? "font-bold" : ""}`}>{d.goals ? pl(d.goals, "goal") : pl(d.shots, "shot")}</span>
              </div>
            ))}
            {!b.attacking.dangerous.length && <p className="text-muted-foreground">No regain-started possession ended in a shot.</p>}
            {i18nNote(b.attacking.dangerous.length - arrows.length)}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Where we lost the ball — and what happened next</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <FullPitch title="Possession loss locations" thirds>
              {lossPts.map((p) => <circle key={p.id} cx={pitchX(p.x)} cy={pitchY(p.y)} r={p.tone === "goal_conceded" ? 1.6 : 0.95} style={{ fill: LOSS_COLOR[p.tone], fillOpacity: p.tone === "not_tagged" ? 0.45 : 0.9 }} className="stroke-background" strokeWidth={0.2} />)}
            </FullPitch>
            <Legend items={lossOrder.slice().reverse().map((t) => [LOSS_COLOR[t], LOSS_LABEL[t]])} />
            {b.defensive.withoutLocation > 0 && <p className="text-xs text-muted-foreground">{b.defensive.withoutLocation} losses have no tagged location.</p>}
          </CardContent>
        </Card>
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">After losing the ball</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {b.defensive.byOutcome.map((o) => (
              <BarRow key={o.key} label={o.label} value={o.count} max={k.possessionsLost} right={`${o.count} · ${pct(k.possessionsLost ? (o.count * 100) / k.possessionsLost : null)}`} />
            ))}
            <div className="text-xs font-semibold pt-1">How we lost it</div>
            {b.defensive.byReason.map((o) => <BarRow key={o.key} label={o.label} value={o.count} max={maxReason} right={String(o.count)} />)}
            <div className="text-xs font-semibold pt-1">Where we lost it</div>
            <div className="flex flex-wrap gap-1.5">{b.defensive.byThird.map((t) => <Badge key={t.key} variant="outline">{t.label}: {t.count}</Badge>)}</div>
            <p className="text-xs text-muted-foreground">Same definition as the Defending page. "Recovered" = a tagged regain before our next on-ball action.</p>
          </CardContent>
        </Card>
      </div>

      {b.defensive.concededAfterLoss.length > 0 && (
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Goals conceded straight after losing the ball</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-1">
            {b.defensive.concededAfterLoss.map((c) => (
              <div key={c.sequenceId} className="flex gap-3 border-b py-1">
                <span className="w-32 truncate">{ml(c.matchId)}</span>
                <span className="tabular-nums w-12">{c.clock}</span>
                <span className="flex-1">{c.reason} in {c.third.toLowerCase()} — {name(c.playerId)}</span>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">A conceded goal tagged after the loss and before our next on-ball action.</p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Players in our counter-attacks</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm [&_td]:px-1.5 [&_th]:px-1.5 [&_th]:align-bottom [&_td:first-child]:pl-0 [&_th:first-child]:pl-0">
              <thead className="text-xs text-muted-foreground"><tr className="text-left"><th className="py-1">Player</th><th className="text-right">Involved</th><th className="text-right">First action</th><th className="text-right">Shots</th><th className="text-right">Goals</th></tr></thead>
              <tbody>{b.attacking.players.map((p) => <tr key={p.playerId} className="border-t tabular-nums"><td className="py-1 font-medium">{name(p.playerId)}</td><td className="text-right">{p.transitions}</td><td className="text-right">{p.firstActions}</td><td className="text-right">{p.shots}</td><td className="text-right">{p.goals}</td></tr>)}</tbody>
            </table>
          </CardContent>
        </Card>
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Players losing the ball</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm [&_td]:px-1.5 [&_th]:px-1.5 [&_th]:align-bottom [&_td:first-child]:pl-0 [&_th:first-child]:pl-0">
              <thead className="text-xs text-muted-foreground"><tr className="text-left"><th className="py-1">Player</th><th className="text-right">Losses</th><th className="text-right">Def. third</th><th className="text-right">Middle</th><th className="text-right">Final third</th><th>Most common</th></tr></thead>
              <tbody>{b.defensive.players.map((p) => <tr key={p.playerId} className="border-t tabular-nums"><td className="py-1 font-medium">{name(p.playerId)}</td><td className="text-right">{p.losses}</td><td className="text-right">{p.defensiveThird}</td><td className="text-right">{p.middleThird}</td><td className="text-right">{p.finalThird}</td><td className="text-xs">{p.leadingReason}</td></tr>)}</tbody>
            </table>
            {r.narrative?.individual.length ? <ul className="mt-3 list-disc pl-5 text-sm space-y-1">{r.narrative.individual.map((i, x) => <li key={x}><span className="font-medium">{i.playerName}:</span> {i.note}</li>)}</ul> : null}
          </CardContent>
        </Card>
      </div>

      {b.trends.length > 1 && (
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Match by match</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm [&_td]:px-1.5 [&_th]:px-1.5 [&_td:first-child]:pl-0 [&_th:first-child]:pl-0">
              <thead className="text-xs text-muted-foreground"><tr className="text-left"><th className="py-1">Match</th><th className="text-right">Regains</th><th className="text-right">→ Final third</th><th className="text-right">Shots</th><th className="text-right">Goals</th><th className="text-right">Possessions lost</th><th className="text-right">Recovered</th><th className="text-right">Conceded after loss</th></tr></thead>
              <tbody>{b.trends.map((t) => <tr key={t.matchId} className="border-t tabular-nums"><td className="py-1 font-medium">{ml(t.matchId)}</td><td className="text-right">{t.attackingTransitions}</td><td className="text-right">{t.reachedFinalThird}</td><td className="text-right">{t.shots}</td><td className="text-right">{t.goals}</td><td className="text-right">{t.defensiveTransitions}</td><td className="text-right">{t.recovered}</td><td className="text-right">{t.conceded}</td></tr>)}</tbody>
            </table>
          </CardContent>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">Coverage: {b.coverage.unknownStarts} possessions had no tagged start and are left out of regain counts; {b.coverage.fastUnknown} regains have no reliable timing for a tempo verdict. No pressing or counter-press speed metric is shown — the tagging has no timing for it.</p>
    </article>
  );
}

function i18nNote(n: number) {
  return n > 0 ? <p className="text-muted-foreground pt-1">{n} without tagged locations are listed but not drawn.</p> : null;
}
