// Build-up & Progression report view. Presentation only: every number comes
// from the build-up engine; the AI text only explains it.
import { TrendingUp } from "lucide-react";
import type { generateBuildupReview } from "@/lib/buildup-review.functions";
import { FullPitch, pitchX } from "@/components/tactical-reports/full-pitch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type R = Awaited<ReturnType<typeof generateBuildupReview>>;
const n = (v: number | null, suf = "") => (v == null ? "n/a" : `${v}${suf}`);

function Kpi({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-16 text-muted-foreground">{label}</span>
      <div className="flex-1 h-3 rounded bg-muted overflow-hidden"><div className="h-full bg-primary" style={{ width: `${(value / Math.max(1, max)) * 100}%` }} /></div>
      <span className="w-8 text-right tabular-nums font-medium">{value}</span>
    </div>
  );
}

export function BuildupReportView({ r }: { r: R }) {
  const b = r.breakdown;
  const k = b.kpis;
  const name = (id: string) => r.names[id] ?? "Unknown player";
  const maxEntry = Math.max(b.entries.left, b.entries.centre, b.entries.right);
  const maxLoss = Math.max(b.lossByChannel.left, b.lossByChannel.centre, b.lossByChannel.right);
  const gk = b.goalKicks;
  const totalEntries = b.entries.left + b.entries.centre + b.entries.right;
  const share = (v: number) => (totalEntries ? `${Math.round((v / totalEntries) * 100)}%` : "");

  return (
    <article className="space-y-6 break-before-page">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2"><TrendingUp className="h-5 w-5 text-primary" /> {r.narrative?.headline ?? "Build-up & progression"}</h2>
        <p className="text-sm text-muted-foreground">{Object.values(r.matchLabels).join(" · ")}</p>
      </div>
      {r.aiError && <p className="text-sm text-destructive print:hidden">AI explanation unavailable: {r.aiError}. Data sections below are complete.</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        <Kpi label="Passes" value={k.passes} sub={`${n(k.passAccuracy, "%")} completed`} />
        <Kpi label="Progressive passes" value={k.progressivePasses} />
        <Kpi label="Progressive carries" value={k.progressiveCarries} />
        <Kpi label="Final-third entries" value={k.finalThirdEntries} sub={`${k.finalThirdEntriesPerMatch} per match`} />
        <Kpi label="Long balls" value={k.longBalls} sub={`${n(k.longBallAccuracy, "%")} completed`} />
        <Kpi label="Goal kicks" value={gk.total} sub={`${gk.short} short · ${gk.long} long`} />
        <Kpi label="Losses in build-up" value={k.buildupLosses} sub={`${k.buildupLossesPerMatch} per match`} />
        <Kpi label="Lost in our third" value={b.lossByThird.defensive} sub="dangerous zone" />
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

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Goal kicks — where they landed</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 items-center">
            <FullPitch title="Goal kick end points" dots={gk.points.map((p) => ({ id: p.id, x: p.x, y: p.y, tone: p.ok ? "primary" : "danger" }))}>
              <line x1={pitchX(35)} y1={0} x2={pitchX(35)} y2={68} className="stroke-muted-foreground/50" strokeWidth={0.3} strokeDasharray="1 1" />
            </FullPitch>
            <div className="space-y-2 text-sm">
              <p><span className="font-semibold">Short (play out):</span> {gk.short} — {gk.shortOk} kept</p>
              <p><span className="font-semibold">Long:</span> {gk.long} — {gk.longOk} won</p>
              {gk.unlocated > 0 && <p className="text-muted-foreground">{gk.unlocated} without an end point tagged</p>}
              <p className="text-xs text-muted-foreground">Dashed line = short/long split (first 35% of pitch). Blue kept, red lost.</p>
            </div>
          </CardContent>
        </Card>

        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Pass completion by third</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {b.thirds.map((t) => (
              <div key={t.third} className="flex items-center gap-2 text-sm">
                <span className="w-24 capitalize text-muted-foreground">{t.third}</span>
                <div className="flex-1 h-3 rounded bg-muted overflow-hidden"><div className="h-full bg-primary" style={{ width: `${t.accuracy ?? 0}%` }} /></div>
                <span className="w-28 text-right tabular-nums">{n(t.accuracy, "%")} ({t.completed}/{t.attempts})</span>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">By where the pass started. {k.passes - k.locatedPasses} passes had no location.</p>
          </CardContent>
        </Card>

        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">How we entered the final third</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 items-center">
            <FullPitch title="Final-third entries" thirds lines={b.entryLines.map((l) => ({ ...l, tone: "primary" }))} />
            <div className="space-y-2">
              <Bar label="Left" value={b.entries.left} max={maxEntry} />
              <Bar label="Centre" value={b.entries.centre} max={maxEntry} />
              <Bar label="Right" value={b.entries.right} max={maxEntry} />
              <p className="text-xs text-muted-foreground">Left {share(b.entries.left)} · Centre {share(b.entries.centre)} · Right {share(b.entries.right)} — completed passes and carries.</p>
            </div>
          </CardContent>
        </Card>

        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Progressive passes & carries</CardTitle></CardHeader>
          <CardContent>
            <FullPitch title="Progressive actions" thirds lines={[
              ...b.progPasses.map((l) => ({ ...l, id: `p${l.id}`, tone: "primary" as const })),
              ...b.progCarries.map((l) => ({ ...l, id: `c${l.id}`, tone: "accent" as const })),
            ]} />
            <p className="text-xs text-muted-foreground mt-2">Blue = passes ({b.progPasses.length}), dark = carries ({b.progCarries.length}). Progressive = tagged as such, or ≥25% of pitch length forward ending in the opponent half.</p>
          </CardContent>
        </Card>

        <Card className="break-inside-avoid lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Where we lost the ball in build-up</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 items-center">
            <FullPitch title="Build-up losses" thirds dots={b.losses.map((l) => ({ id: l.id, x: l.x, y: l.y, tone: l.x < 100 / 3 ? "danger" : "muted" }))} />
            <div className="space-y-2">
              <p className="text-sm"><span className="font-semibold text-destructive">{b.lossByThird.defensive}</span> in our defensive third · <span className="font-semibold">{b.lossByThird.middle}</span> in midfield</p>
              <Bar label="Left" value={b.lossByChannel.left} max={maxLoss} />
              <Bar label="Centre" value={b.lossByChannel.centre} max={maxLoss} />
              <Bar label="Right" value={b.lossByChannel.right} max={maxLoss} />
              <p className="text-xs text-muted-foreground">Same possession-loss count as the Defending page.</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="break-inside-avoid">
        <CardHeader><CardTitle className="text-base">Players in build-up</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-xs"><tr className="text-left">
              <th className="py-1">Player</th><th className="text-right">Passes</th><th className="text-right">Completed</th><th className="text-right">Prog. passes</th><th className="text-right">Prog. carries</th><th className="text-right">Final-third entries</th><th className="text-right">Losses own half</th>
            </tr></thead>
            <tbody>
              {b.players.slice(0, 15).map((p) => (
                <tr key={p.playerId} className="border-t">
                  <td className="py-1">{name(p.playerId)}</td>
                  <td className="text-right tabular-nums">{p.passes}</td>
                  <td className="text-right tabular-nums">{p.passes ? `${Math.round((p.passOk / p.passes) * 100)}%` : "—"}</td>
                  <td className="text-right tabular-nums">{p.progressivePasses}</td>
                  <td className="text-right tabular-nums">{p.progressiveCarries}</td>
                  <td className="text-right tabular-nums">{p.finalThirdEntries}</td>
                  <td className="text-right tabular-nums">{p.lossesOwnHalf}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {r.narrative?.individual.length ? (
            <ul className="mt-3 list-disc pl-5 text-sm space-y-1">{r.narrative.individual.map((i, x) => <li key={x}><span className="font-medium">{i.playerName}:</span> {i.note}</li>)}</ul>
          ) : null}
        </CardContent>
      </Card>
    </article>
  );
}
