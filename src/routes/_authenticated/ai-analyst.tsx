import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { AlertTriangle, Info } from "lucide-react";

import { getAiAnalystLosses } from "@/lib/ai-analyst.functions";
import { guardRoute } from "@/lib/module-guard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/ai-analyst")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "match_analysis",
      permission: ["match_analysis.view", "match_analysis.manage", "match_analysis.review"],
    }),
  head: () => ({
    meta: [
      { title: "AI Analyst — Lost Possessions · Shabana FC" },
      { name: "description", content: "Fixed coaching questions on where, why and how often our team loses possession, with transparent match selection." },
      { property: "og:title", content: "AI Analyst — Lost Possessions · Shabana FC" },
      { property: "og:description", content: "Where, why and how often our team loses possession across selected matches." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AiAnalystPage,
});

const REASON_LABEL: Record<string, string> = {
  archived: "Archived",
  unfinished: "Unfinished",
  friendly: "Friendly (filtered)",
  manual: "Excluded by you",
  included: "Included",
};

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");

function AiAnalystPage() {
  const fetchLosses = useServerFn(getAiAnalystLosses);
  const [includeFriendlies, setIncludeFriendlies] = useState(true);
  const [manualExcluded, setManualExcluded] = useState<string[]>([]);
  const filter = { includeFriendlies, manualExcluded };
  const q = useQuery({
    queryKey: ["ai-analyst", "losses", filter],
    queryFn: () => fetchLosses({ data: filter }),
    placeholderData: (prev) => prev,
  });
  const d = q.data;

  const toggleManual = (id: string, include: boolean) =>
    setManualExcluded((cur) => (include ? cur.filter((x) => x !== id) : [...cur, id]));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">AI Analyst</h1>
        <p className="text-sm text-muted-foreground">
          Fixed questions about our team losing the ball. Uses the same lost-possession count as the Defending page.
        </p>
      </header>

      <Card>
        <CardHeader><CardTitle className="text-base">Match selection</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-6">
            <div className="flex items-center gap-2">
              <Switch id="fr" checked={includeFriendlies} onCheckedChange={setIncludeFriendlies} />
              <Label htmlFor="fr">Include friendlies</Label>
            </div>
          </div>
          {d && (
            <>
              <p className="text-sm font-medium">
                {d.includedCount} matches included · {d.matches.length - d.includedCount} excluded
                {" "}(unfinished {d.excludedCounts.unfinished ?? 0}, friendlies {d.excludedCounts.friendly ?? 0}, by you {d.excludedCounts.manual ?? 0})
              </p>
              <details className="rounded-md border p-3">
                <summary className="cursor-pointer text-sm">Show every match and why</summary>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {d.matches.map((m) => {
                    const blocked = m.reason === "unfinished" || m.reason === "friendly";
                    return (
                      <li key={m.id} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={m.reason === "included"}
                          disabled={blocked}
                          onCheckedChange={(v) => toggleManual(m.id, v === true)}
                          aria-label={`Include ${m.label}`}
                        />
                        <span className="flex-1 truncate">{m.label}</span>
                        <Badge variant={m.reason === "included" ? "default" : "outline"}>{REASON_LABEL[m.reason]}</Badge>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">Excluding a match here only changes this analysis. Stored matches are never edited.</p>
              </details>
            </>
          )}
        </CardContent>
      </Card>

      {q.isLoading || !d ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm">
            {d.confidence.label || d.confidence.lowEventCount ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
            <div>
              {d.confidence.label && <p className="font-semibold">{d.confidence.label}</p>}
              {d.confidence.lowEventCount && <p className="font-semibold">Very few events — treat as anecdotal.</p>}
              <p className="text-muted-foreground">{d.confidence.caveat}</p>
            </div>
          </div>

          <Question title="1. How many possessions do we lose?">
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Possessions lost" value={d.possessionsLost} hint={d.includedCount ? `${(d.possessionsLost / d.includedCount).toFixed(1)} per match` : undefined} />
              <Stat label="Turnovers (tagged)" value={d.turnoverTags} hint="Raw tag count — a different measure" />
              <Stat label="Matches" value={d.includedCount} />
            </div>
            <p className="text-xs text-muted-foreground">
              Possessions lost counts each of our possessions once when it ends with the opponent getting the ball (failed action, turnover, offside, foul or corner conceded). Turnovers (tagged) counts every event tagged as a turnover. The two are not expected to be equal.
            </p>
          </Question>

          <Question title="2. Where do we lose it?">
            <p className="text-sm">
              Location known for <strong>{d.located}</strong> of {d.possessionsLost} losses · missing for <strong>{d.withoutLocation}</strong>.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Defensive third" value={d.thirds.defensive} hint={`${pct(d.thirds.defensive, d.located)} of located losses`} />
              <Stat label="Middle third" value={d.thirds.middle} hint={`${pct(d.thirds.middle, d.located)} of located losses`} />
              <Stat label="Attacking third" value={d.thirds.attacking} hint={`${pct(d.thirds.attacking, d.located)} of located losses`} />
            </div>
            <p className="text-xs text-muted-foreground">Percentages use only losses with a recorded location; they do not describe the {d.withoutLocation} losses without one.</p>
          </Question>

          <Question title="3. How do we lose it?">
            <p className="text-sm font-medium">Failed actions</p>
            <Rows rows={d.byReason.filter((r) => r.key.startsWith("unsuccessful:")).map((r) => ({ k: r.key, label: r.label, n: r.count }))} total={d.possessionsLost} />
            <p className="pt-2 text-sm font-medium">Turnover, foul, offside and conceded-corner tags</p>
            <Rows rows={d.byReason.filter((r) => !r.key.startsWith("unsuccessful:")).map((r) => ({ k: r.key, label: r.label, n: r.count }))} total={d.possessionsLost} />
            <div className="flex items-start gap-2 rounded-md border p-2 text-xs text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
              <span>Data quality: these four categories are sensitive to event order. When several events share the same minute and second and have no video time, a follow-up tag may be counted as a separate loss, so these counts may be inflated. Failed-action counts are not affected.</span>
            </div>
          </Question>

          <Question title="4. What happens after we lose it?">
            <p className="text-sm font-medium">Next recorded event for our team</p>
            <Rows rows={d.byOutcome.map((r) => ({ k: r.key, label: r.label, n: r.count }))} total={d.possessionsLost} />
            <p className="text-xs text-muted-foreground">Recorded recoveries: {d.recoveries} of {d.possessionsLost} ({pct(d.recoveries, d.possessionsLost)}). The recorded recovery percentage is a minimum based on available tagging, not a complete measure of actual recoveries.</p>
            <p className="text-xs text-muted-foreground">“Nothing tagged after” means no subsequent event was recorded; it does not establish what the opponent did. Opponent actions are not comprehensively tagged, so opponent possession, progression or shots are not inferred.</p>
          </Question>

          <Question title="5. Which players are tagged on most losses?">
            <Rows rows={d.players.map((p) => ({ k: p.playerId, label: p.name, n: p.losses, extra: `${p.defensiveThird} in own third` }))} total={d.possessionsLost} />
            <p className="text-xs text-muted-foreground">Raw counts only — not adjusted for minutes played, touches, role, or involvement opportunities. This is not a ranking of fault.</p>
          </Question>

          <Question title="6. Match by match">
            <Rows rows={d.trends.map((t) => ({ k: t.matchId, label: t.label, n: t.losses, extra: `${d.eventsByMatch[t.matchId] ?? 0} tagged events · recovered ${t.recovered}` }))} total={Math.max(1, ...d.trends.map((t) => t.losses))} />
            <p className="text-xs text-muted-foreground">Matches with more complete or extensive tagging may show higher raw counts. Raw totals alone are not evidence that one match was worse.</p>
          </Question>
        </>
      )}
    </div>
  );
}

function Question({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Rows({ rows, total }: { rows: { k: string; label: string; n: number; extra?: string }[]; total: number }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No data for this selection.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.k} className="space-y-1">
          <div className="flex justify-between gap-2 text-sm">
            <span className="truncate">{r.label}</span>
            <span className="tabular-nums">{r.n}{r.extra ? ` · ${r.extra}` : ""}</span>
          </div>
          <div className="h-2 rounded bg-muted">
            <div className="h-2 rounded bg-primary" style={{ width: `${total > 0 ? (r.n / total) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
