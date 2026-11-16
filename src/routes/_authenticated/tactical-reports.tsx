import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { FileText, Loader2, Printer, Shield, Sparkles } from "lucide-react";

import { generateDefensiveReview, listDefensiveReviewMatches } from "@/lib/defensive-review.functions";
import { generateBuildupReview } from "@/lib/buildup-review.functions";
import { BuildupReportView } from "@/components/tactical-reports/buildup-report";
import { generateFinalThirdReview } from "@/lib/final-third-review.functions";
import { FinalThirdReportView } from "@/components/tactical-reports/final-third-report";
import { generateTransitionReview } from "@/lib/transition-review.functions";
import { TransitionReportView } from "@/components/tactical-reports/transition-report";
import { CAUSE_LABEL } from "@/lib/defensive-review/engine";
import { guardRoute } from "@/lib/module-guard";
import { HalfPitch, chainPath } from "@/components/tactical-reports/half-pitch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/tactical-reports")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "match_analysis",
      permission: ["match_analysis.view", "match_analysis.manage", "match_analysis.review"],
    }),
  head: () => ({
    meta: [
      { title: "Tactical Reports — Defending, Build-up, Finishing & Transitions · Shabana FC" },
      { name: "description", content: "Generate tactical reports for one or more matches: why we conceded, how we built up, and how we created and finished chances — with maps." },
      { property: "og:title", content: "Tactical Reports — Defending, Build-up, Finishing & Transitions · Shabana FC" },
      { property: "og:description", content: "Why we conceded goals and chances, explained from tagged match data with maps." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TacticalReportsPage,
});

type Review = Awaited<ReturnType<typeof generateDefensiveReview>>;

const PILLARS = [
  { id: "defending", label: "Defending & conceded chances", ready: true, hint: "Goals/chances against, set pieces, clearances & second balls, defensive-third turnovers, individual errors" },
  { id: "buildup", label: "Build-up & progression", ready: true, hint: "Goal kicks, playing out, losses in build-up, progressive passes/carries, final-third entries" },
  { id: "final_third", label: "Final third & finishing", ready: true, hint: "Shot creation & quality, xG vs goals, goal frame, crosses, entries → shots, finishers & creators" },
  { id: "counter", label: "Counter-attacks & transitions", ready: true, hint: "Where we win the ball and what follows, counter-attacks to shots/goals, losses and what happened next" },
];

function TacticalReportsPage() {
  const listFn = useServerFn(listDefensiveReviewMatches);
  const genFn = useServerFn(generateDefensiveReview);
  const { data: matches, isLoading } = useQuery({ queryKey: ["defensive-review-matches"], queryFn: () => listFn() });
  const [selected, setSelected] = useState<string[]>([]);
  const [leagueOnly, setLeagueOnly] = useState(false);
  const [withAi, setWithAi] = useState(true);
  const buFn = useServerFn(generateBuildupReview);
  const ftFn = useServerFn(generateFinalThirdReview);
  const trFn = useServerFn(generateTransitionReview);
  const [sections, setSections] = useState<string[]>(["defending", "buildup", "final_third", "counter"]);
  const gen = useMutation({
    mutationFn: async () => {
      const d = { data: { matchIds: selected, withAi } };
      const [def, bu, ft, tr] = await Promise.all([
        sections.includes("defending") ? genFn(d) : Promise.resolve(null),
        sections.includes("buildup") ? buFn(d) : Promise.resolve(null),
        sections.includes("final_third") ? ftFn(d) : Promise.resolve(null),
        sections.includes("counter") ? trFn(d) : Promise.resolve(null),
      ]);
      return { def, bu, ft, tr };
    },
  });

  const shown = useMemo(() => (matches ?? []).filter((m) => !leagueOnly || m.competitionType === "league"), [matches, leagueOnly]);
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 20 ? s : [...s, id]));

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="print:hidden">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Sparkles className="h-6 w-6 text-primary" /> Tactical Reports</h1>
        <p className="text-muted-foreground text-sm">Pick matches and report sections, then generate. Numbers come from tagged events; the AI only explains them.</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px] print:hidden">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">1. Matches ({selected.length} selected)</CardTitle>
            <div className="flex items-center gap-2">
              <Switch id="league" checked={leagueOnly} onCheckedChange={setLeagueOnly} />
              <Label htmlFor="league" className="text-sm">League only</Label>
              <Button size="sm" variant="ghost" onClick={() => setSelected(shown.slice(0, 20).map((m) => m.id))}>Select shown</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
            </div>
          </CardHeader>
          <CardContent className="max-h-[320px] overflow-y-auto space-y-1">
            {isLoading && <Skeleton className="h-40" />}
            {shown.map((m) => (
              <label key={m.id} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted cursor-pointer">
                <Checkbox checked={selected.includes(m.id)} onCheckedChange={() => toggle(m.id)} />
                <span className="font-medium">vs {m.opponent}</span>
                {m.score && <span className="text-sm tabular-nums">{m.score}</span>}
                <Badge variant="outline" className="ml-auto">{m.competition || m.competitionType}</Badge>
                <span className="text-xs text-muted-foreground w-20 text-right">{m.kickoffAt ? new Date(m.kickoffAt).toLocaleDateString() : ""}</span>
              </label>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">2. Report sections</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {PILLARS.map((p) => (
              <div key={p.id} className="flex items-start gap-3">
                <Checkbox checked={p.ready && sections.includes(p.id)} disabled={!p.ready} onCheckedChange={() => setSections((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))} />
                <div>
                  <div className={`text-sm font-medium ${p.ready ? "" : "text-muted-foreground"}`}>{p.label}</div>
                  <div className="text-xs text-muted-foreground">{p.hint}</div>
                </div>
              </div>
            ))}
            <div className="flex items-center gap-2 pt-2 border-t">
              <Switch id="ai" checked={withAi} onCheckedChange={setWithAi} />
              <Label htmlFor="ai" className="text-sm">AI written explanation</Label>
            </div>
            <Button className="w-full" disabled={!selected.length || !sections.length || gen.isPending} onClick={() => gen.mutate()}>
              {gen.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              {gen.isPending ? "Analysing matches…" : "Generate report"}
            </Button>
            {gen.isError && <p className="text-sm text-destructive">{(gen.error as Error).message}</p>}
          </CardContent>
        </Card>
      </div>

      {gen.data && (
        <div className="tactical-report-print space-y-10">
          <ReportCover data={gen.data} />
          {gen.data.def && <ReportView r={gen.data.def} />}
          {gen.data.bu && <BuildupReportView r={gen.data.bu} />}
          {gen.data.ft && <FinalThirdReportView r={gen.data.ft} />}
          {gen.data.tr && <TransitionReportView r={gen.data.tr} />}
        </div>
      )}
    </div>
  );
}

type Generated = { def: { matchLabels: Record<string, string>; generatedAt: string } | null; bu: { matchLabels: Record<string, string>; generatedAt: string } | null; ft: { matchLabels: Record<string, string>; generatedAt: string } | null; tr: { matchLabels: Record<string, string>; generatedAt: string } | null };
const SECTION_TITLE = { def: "Defending & conceded chances", bu: "Build-up & progression", ft: "Final third & finishing", tr: "Counter-attacks & transitions" } as const;

function ReportCover({ data }: { data: Generated }) {
  const parts = (Object.keys(SECTION_TITLE) as (keyof Generated)[]).filter((k) => data[k]);
  const first = parts.map((k) => data[k]).find(Boolean)!;
  const labels = Object.values(first.matchLabels);
  return (
    <header className="report-cover rounded-xl border bg-card p-5 flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Shabana FC · Performance analysis</p>
        <h2 className="text-2xl font-bold">Tactical report — {labels.length === 1 ? labels[0] : `${labels.length} matches`}</h2>
        {labels.length > 1 && <p className="text-sm text-muted-foreground">{labels.join(" · ")}</p>}
        <ol className="text-sm flex flex-wrap gap-x-4 gap-y-1 pt-1">
          {parts.map((k, i) => <li key={k}><span className="font-semibold text-primary">{i + 1}.</span> {SECTION_TITLE[k]}</li>)}
        </ol>
        <p className="text-xs text-muted-foreground pt-1">Generated {new Date(first.generatedAt).toLocaleString()} · every number comes from tagged match events; the written analysis only explains them.</p>
      </div>
      <Button variant="outline" className="print:hidden" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print / Save PDF</Button>
    </header>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

const RESULT_TONE = { goal: "goal", saved: "saved", off_target: "miss" } as const;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "n/a");

function ReportView({ r }: { r: Review }) {
  const b = r.breakdown;
  const k = b.kpis;
  const name = (id: string | null) => (id ? r.names[id] ?? "Unknown player" : "—");
  const goals = b.chances.filter((c) => c.result === "goal");
  const story = (id: string) => r.narrative?.goalStories.find((g) => g.chanceId === id)?.story;
  const maxWin = Math.max(1, ...b.byWindow.map((w) => w.chances));

  return (
    <article className="space-y-6 report-section">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2"><Shield className="h-5 w-5 text-primary" /> {r.narrative?.headline ?? "Defensive breakdown"}</h2>
        <p className="text-sm text-muted-foreground">{Object.values(r.matchLabels).join(" · ")} — {b.eventCount} tagged events</p>
      </div>
      {r.aiError && <p className="text-sm text-destructive print:hidden">AI explanation unavailable: {r.aiError}. Data sections below are complete.</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        <Kpi label="Chances against" value={k.chances} />
        <Kpi label="On target" value={k.onTarget} />
        <Kpi label="Goals conceded" value={k.goals} />
        <Kpi label="Saves" value={k.saves} />
        <Kpi label="xG against" value={k.xgAgainst ?? "n/a"} sub="located shots only" />
        <Kpi label="Corners conceded" value={k.cornersConceded} />
        <Kpi label="Failed clearances" value={k.failedClearances} sub={`of ${k.clearances}`} />
        <Kpi label="Aerials lost" value={k.aerialLost} sub={`of ${k.aerialDuels}`} />
      </div>

      {r.narrative && (
        <Card>
          <CardHeader><CardTitle className="text-base">Analyst summary</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed">
            {r.narrative.summary.map((p, i) => <p key={i}>{p}</p>)}
            {r.narrative.mainProblems.length > 0 && (
              <ol className="list-decimal pl-5 space-y-1">
                {r.narrative.mainProblems.map((p, i) => <li key={i}><span className="font-semibold">{p.title}:</span> {p.evidence}</li>)}
              </ol>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Chances against us — location & result</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 items-start">
            <HalfPitch title="Shot locations against us" points={b.chances.filter((c) => c.x != null).map((c, i) => ({ key: c.id, x: c.x!, y: c.y!, tone: RESULT_TONE[c.result], label: String(i + 1) }))} />
            <div className="text-xs space-y-1">
              <div className="flex gap-3"><span className="text-destructive font-semibold">● Goal</span><span className="text-primary font-semibold">● Saved</span><span className="text-muted-foreground font-semibold">● Off target</span></div>
              {b.chances.map((c, i) => (
                <div key={c.id} className="flex gap-2 border-b py-1">
                  <span className="font-bold w-5">{i + 1}</span>
                  <span className="tabular-nums w-12">{c.clock}</span>
                  <span className="flex-1">{CAUSE_LABEL[c.cause]}</span>
                  <span className="tabular-nums">{c.distanceM != null ? `${c.distanceM}m` : ""}</span>
                </div>
              ))}
              {b.chances.length > b.chances.filter((c) => c.x != null).length && <p className="text-muted-foreground pt-1">Unnumbered chances have no tagged location.</p>}
            </div>
          </CardContent>
        </Card>

        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Root causes (from tagged chains, 25s before each chance)</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {b.causeCounts.map((c) => (
              <div key={c.cause} className="text-sm">
                <div className="flex justify-between"><span>{c.label}</span><span className="tabular-nums">{c.chances} chances · <span className="text-destructive font-semibold">{c.goals} goals</span></span></div>
                <div className="h-2 rounded bg-muted overflow-hidden"><div className="h-full bg-primary" style={{ width: `${(c.chances / Math.max(1, k.chances)) * 100}%` }} /></div>
              </div>
            ))}
            {!b.causeCounts.length && <p className="text-sm text-muted-foreground">No chances against us were tagged.</p>}
            <div className="pt-3">
              <div className="text-xs font-semibold mb-1">When chances came (match minute)</div>
              <div className="flex items-end gap-2 h-24">
                {b.byWindow.map((w) => (
                  <div key={w.label} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full flex flex-col justify-end h-16">
                      <div className="w-full bg-primary/70 rounded-t relative" style={{ height: `${(w.chances / maxWin) * 100}%` }}>
                        {w.goals > 0 && <div className="absolute inset-x-0 bottom-0 bg-destructive rounded-t" style={{ height: `${(w.goals / Math.max(1, w.chances)) * 100}%` }} />}
                      </div>
                    </div>
                    <span className="text-[10px] text-muted-foreground">{w.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {goals.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">How each goal was conceded</CardTitle></CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            {goals.map((g) => (
              <div key={g.id} className="grid grid-cols-[160px_1fr] gap-3 break-inside-avoid">
                <HalfPitch title={`Goal at ${g.clock}`} points={[...g.chain.filter((s) => s.x != null).map((s) => ({ key: s.id, x: s.x! > 50 ? 100 - s.x! : s.x!, y: s.x! > 50 ? 100 - s.y! : s.y!, tone: (s.side === "own" && s.success === false ? "warn" : "info") as "warn" | "info" })), ...(g.x != null ? [{ key: g.id, x: g.x, y: g.y!, tone: "goal" as const, label: "G" }] : [])]}>
                  <path d={chainPath([...g.chain, { x: g.x, y: g.y }])} className="fill-none stroke-foreground/50" strokeWidth={0.35} strokeDasharray="1 0.6" />
                </HalfPitch>
                <div className="text-xs space-y-1">
                  <div className="font-semibold text-sm">{r.matchLabels[g.matchId]} — {g.clock}</div>
                  <Badge variant="destructive">{CAUSE_LABEL[g.cause]}</Badge>
                  {story(g.id) && <p className="text-sm">{story(g.id)}</p>}
                  <ol className="space-y-0.5 pt-1">
                    {g.chain.map((s) => (
                      <li key={s.id} className={s.side === "own" && s.success === false ? "text-destructive" : ""}>
                        <span className="tabular-nums">{s.clock}</span> {s.side === "own" ? "Us" : "Opp"} · {s.type.replace(/_/g, " ")}{s.success === false ? " (failed)" : ""}{s.side === "own" && s.playerId ? ` — ${name(s.playerId)}` : ""}
                      </li>
                    ))}
                    {!g.chain.length && <li className="text-muted-foreground">No events tagged in the 25 seconds before.</li>}
                  </ol>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Failed clearances</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <HalfPitch title="Failed clearance locations" points={b.failedClearances.map((p) => ({ key: p.id, x: p.x, y: p.y, tone: "warn" }))} />
            <p className="text-xs">6-yard box <b>{b.clearanceZones.sixYard}</b> · Penalty box <b>{b.clearanceZones.box}</b> · Outside <b>{b.clearanceZones.outside}</b> — success {pct(k.clearances - k.failedClearances, k.clearances)}</p>
          </CardContent>
        </Card>
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Corners conceded & lost aerials</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <HalfPitch title="Corners and lost aerial duels" points={[...b.corners.points.map((p) => ({ key: p.id, x: p.x, y: p.y, tone: "info" as const })), ...b.aerialLost.filter((p) => p.x <= 50).map((p) => ({ key: p.id, x: p.x, y: p.y, tone: "warn" as const }))]} />
            <p className="text-xs">Corners: left {b.corners.left} · right {b.corners.right} · Aerials won {pct(k.aerialDuels - k.aerialLost, k.aerialDuels)}</p>
          </CardContent>
        </Card>
        <Card className="break-inside-avoid">
          <CardHeader><CardTitle className="text-base">Turnovers in our defensive third</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <HalfPitch title="Defensive-third turnovers" points={b.defensiveLosses.map((p) => ({ key: p.id, x: p.x, y: p.y, tone: "goal" }))} />
            <p className="text-xs">{k.defensiveThirdLosses} possessions lost inside our defensive third.</p>
          </CardContent>
        </Card>
      </div>

      <Card className="break-inside-avoid">
        <CardHeader><CardTitle className="text-base">Individual defensive issues</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Player</th><th>Failed clearances</th><th>Aerials lost</th><th>Def. third losses</th><th>Errors → shot</th><th>Penalties conceded</th><th>In chance chains</th></tr></thead>
              <tbody>
                {b.players.map((p) => (
                  <tr key={p.playerId} className="border-t tabular-nums"><td className="py-1 font-medium">{name(p.playerId)}</td><td>{p.failedClearances}</td><td>{p.aerialLost}</td><td>{p.defensiveThirdLosses}</td><td>{p.errors}</td><td>{p.penaltiesConceded}</td><td>{p.inChains}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.narrative?.individual.map((i) => <p key={i.playerName} className="text-sm"><b>{i.playerName}:</b> {i.note}</p>)}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Generated {new Date(r.generatedAt).toLocaleString()}. Causes use only tagged events (25s window; goals from penalties go back to the penalty award). Defensive-third losses use the Defending page definition; a chance with no tagged trigger is shown as such.</p>
    </article>
  );
}
