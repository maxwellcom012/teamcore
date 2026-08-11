import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CHANNEL_LABELS,
  type LiveEventRow,
  type LiveSequenceRow,
} from "@/lib/live-analysis/taxonomy";
import { computeLiveResults, type ChannelRow, type ResultScope } from "@/lib/live-analysis/results";

function Stat({ label, value }: { label: string; value: string | number | null }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b py-1 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{value ?? "—"}</span>
    </div>
  );
}

function ChannelTable({ rows, title }: { rows: ChannelRow[]; title: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{title}</p>
      <div className="overflow-hidden rounded-md border">
        <table className="w-full text-xs">
          <thead className="bg-muted/50">
            <tr>
              <th className="p-1.5 text-left font-semibold">Channel</th>
              <th className="p-1.5 text-right font-semibold">Entries</th>
              <th className="p-1.5 text-right font-semibold">Chances</th>
              <th className="p-1.5 text-right font-semibold">Shots</th>
              <th className="p-1.5 text-right font-semibold">Goals</th>
              <th className="p-1.5 text-right font-semibold">%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.channel} className="border-t">
                <td className="p-1.5">{CHANNEL_LABELS[r.channel]}</td>
                <td className="p-1.5 text-right tabular-nums">{r.entries}</td>
                <td className="p-1.5 text-right tabular-nums">{r.chances}</td>
                <td className="p-1.5 text-right tabular-nums">{r.shots}</td>
                <td className="p-1.5 text-right tabular-nums">{r.goals}</td>
                <td className="p-1.5 text-right tabular-nums">{r.share ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function LiveResultsDashboard({
  events,
  sequences,
  playerLabel,
  defaultScope = "full_match",
}: {
  events: LiveEventRow[];
  sequences: LiveSequenceRow[];
  playerLabel: (id: string | null) => string;
  defaultScope?: ResultScope;
}) {
  const [scope, setScope] = useState<ResultScope>(defaultScope);
  const r = useMemo(
    () => computeLiveResults(events, sequences, scope, playerLabel),
    [events, sequences, scope, playerLabel],
  );

  return (
    <div className="space-y-3">
      <Tabs value={scope} onValueChange={(v) => setScope(v as ResultScope)}>
        <TabsList>
          <TabsTrigger value="first_half">1st Half</TabsTrigger>
          <TabsTrigger value="second_half">2nd Half</TabsTrigger>
          <TabsTrigger value="full_match">Full Match</TabsTrigger>
        </TabsList>
      </Tabs>

      {r.totalEvents + r.totalSequences === 0 && (
        <p className="text-sm text-muted-foreground">
          No live events tagged in this period yet — results appear as soon as you tag.
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Our Attack</CardTitle>
          </CardHeader>
          <CardContent className="py-0 pb-3">
            <Stat label="Build-Ups" value={r.attack.buildUps} />
            <Stat label="Successful Build-Ups" value={r.attack.successfulBuildUps} />
            <Stat
              label="Progression %"
              value={r.attack.progressionPct === null ? null : `${r.attack.progressionPct}%`}
            />
            <Stat label="Final Third Entries" value={r.attack.finalThirdEntries} />
            <Stat label="Box Entries" value={r.attack.boxEntries} />
            <Stat label="Chances Created" value={r.attack.chances} />
            <Stat label="Shots" value={r.attack.shots} />
            <Stat label="Goals" value={r.attack.goals} />
            <Stat label="Build-Up Losses" value={r.attack.losses} />
            <Stat label="Main Breakdown" value={r.attack.mainBreakdown} />
            <Stat label="Most Successful Route" value={r.attack.bestRoute} />
            <Stat label="Most Frequent Route" value={r.attack.mostFrequentRoute} />
            <Stat label="Most Common Combination" value={r.attack.mostCommonCombination} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Our Defence</CardTitle>
          </CardHeader>
          <CardContent className="py-0 pb-3">
            <Stat label="High Press Attempts" value={r.defence.highPress} />
            <Stat label="Press Regains" value={r.defence.pressRegains} />
            <Stat label="Forced Long Balls" value={r.defence.forcedLongBalls} />
            <Stat
              label="Press Success %"
              value={r.defence.pressSuccessPct === null ? null : `${r.defence.pressSuccessPct}%`}
            />
            <Stat label="Mid Block Actions" value={r.defence.midBlock} />
            <Stat label="Low Block Actions" value={r.defence.lowBlock} />
            <Stat label="Direct Balls" value={r.defence.directBalls} />
            <Stat label="Second Balls Won" value={r.defence.secondBallsWon} />
            <Stat label="Second Balls Lost" value={r.defence.secondBallsLost} />
            <Stat label="Opponent Entries" value={r.defence.opponentEntries} />
            <Stat label="Opponent Chances" value={r.defence.opponentChances} />
            <Stat label="Opponent Shots" value={r.defence.opponentShots} />
            <Stat label="Opponent Goals" value={r.defence.opponentGoals} />
            <Stat
              label="Main Defensive Problem"
              value={r.defence.mainProblem ? CHANNEL_LABELS[r.defence.mainProblem] : null}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Key Positives</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 pb-3 text-sm">
            {r.positives.length === 0 ? (
              <p className="text-muted-foreground">—</p>
            ) : (
              r.positives.map((p) => <p key={p}>• {p}</p>)
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Key Problems</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 pb-3 text-sm">
            {r.problems.length === 0 ? (
              <p className="text-muted-foreground">—</p>
            ) : (
              r.problems.map((p) => <p key={p}>• {p}</p>)
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm">Channels</CardTitle>
          <div className="flex gap-2">
            {r.dominantChannelFor && (
              <Badge variant="secondary">
                Our dominant: {CHANNEL_LABELS[r.dominantChannelFor]}
              </Badge>
            )}
            {r.problemChannelAgainst && (
              <Badge variant="destructive">
                Problem: {CHANNEL_LABELS[r.problemChannelAgainst]}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 pb-3 md:grid-cols-2">
          <ChannelTable rows={r.channelsFor} title="Our attack" />
          <ChannelTable rows={r.channelsAgainst} title="Opponent attacks against us" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Build-Up Analysis</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-x-6 pb-3 md:grid-cols-2">
          <div>
            <Stat label="Total Build-Ups" value={r.attack.buildUps} />
            <Stat label="Progressed / Successful" value={r.attack.successfulBuildUps} />
            <Stat label="Reached Final Third" value={r.attack.finalThirdEntries} />
            <Stat label="Entered Box" value={r.attack.boxEntries} />
            <Stat label="Created Shot" value={r.attack.shots} />
            <Stat label="Created Chance" value={r.attack.chances} />
            <Stat label="Lost" value={r.attack.losses} />
            <Stat
              label="Success %"
              value={r.attack.progressionPct === null ? null : `${r.attack.progressionPct}%`}
            />
          </div>
          <div>
            <Stat label="Most successful route" value={r.attack.bestRoute} />
            <Stat label="Most frequent route" value={r.attack.mostFrequentRoute} />
            <Stat
              label="Most frequent breakdown point"
              value={r.attack.mostFrequentBreakdownPoint}
            />
            <Stat label="Most common player combination" value={r.attack.mostCommonCombination} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
