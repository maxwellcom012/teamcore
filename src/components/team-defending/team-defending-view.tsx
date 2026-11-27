import { FlankBalancePanel } from "@/components/team-game-flow/game-flow-panels";
// Team Profile → Out of Possession → Defending.
// Coach-facing presentation over canonical action and sequence engines only.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TeamGlobalFilterBar } from "@/components/team-profile/team-filter-bar";
import { buildMatchLabels } from "@/components/team-profile/match-label";
import { Bars, Empty, Panel, Stat, fmt, pct } from "@/components/team-passing/passing-primitives";
import { listPlayers } from "@/lib/players.functions";
import { useTeamAnalysis } from "@/hooks/use-team-analysis";
import { toSequenceScope, useTeamFilters } from "@/lib/team-filters";

import { ActionMapLegend, ActionPointMap, ConcededGoalsMap, RecoveryThirdMap } from "./defensive-maps";
import { DefensiveBenchmarkTrend } from "./defensive-benchmark-trend";
import { LossPressureMap } from "./loss-pressure-map";

interface RosterPlayer {
  id: string;
  full_name: string;
  jersey_number?: number | null;
}

const MAP_KEYS = [
  { key: "recoveries", label: "Recoveries" },
  { key: "tackle", label: "Tackles" },
  { key: "interception", label: "Interceptions" },
  { key: "clearance", label: "Clearances" },
  { key: "duel", label: "Duels & aerials" },
] as const;

export function TeamDefendingView() {
  const { filters } = useTeamFilters();
  const [mapKey, setMapKey] = useState("recoveries");

  const datasetQ = useTeamAnalysis("defending", filters);
  const rosterQ = useQuery({
    queryKey: ["players", "list", { status: "all", pageSize: 200 }] as const,
    queryFn: () => listPlayers({ data: { status: "all", page: 1, pageSize: 200 } }),
  });

  const scoped = datasetQ.data ? { ...datasetQ.data.result, matches: datasetQ.data.matches } : null;
  const sequenceAnalysis = scoped;
  const roster = useMemo(
    () => new Map(((rosterQ.data?.rows ?? []) as RosterPlayer[]).map((player) => [player.id, player])),
    [rosterQ.data],
  );
  const matchLabels = useMemo(() => buildMatchLabels(scoped?.matches ?? []), [scoped]);
  const lossAnalysis = scoped?.lossAnalysis;
  if (datasetQ.isLoading) return <LoadingRows rows={6} />;
  if (datasetQ.error) return <ErrorState message={(datasetQ.error as Error).message} reset={() => datasetQ.refetch()} />;
  if (!lossAnalysis) return null;
  if (!scoped) return null;

  const analysis = scoped.analysis;
  const transition = sequenceAnalysis?.transition;
  const response = transition?.defensive;
  const recoveryToAttack = sequenceAnalysis?.recoveryToAttack;
  const selectedMap = mapKey === "recoveries"
    ? {
        label: "Recoveries",
        points: analysis.recovery.points,
        missing: analysis.recovery.recoveries - analysis.recovery.withLocation,
        totals: null,
      }
    : (() => {
        const family = analysis.families.find((entry) => entry.key === mapKey);
        return family
          ? { label: family.label, points: family.points, missing: family.withoutLocation, totals: family.totals }
          : { label: "Defensive actions", points: [], missing: 0, totals: null };
      })();
  const knownPlayerLosses = lossAnalysis.players.filter((row) => roster.has(row.playerId));
  const defensiveThirdShare = lossAnalysis.total > 0
    ? (lossAnalysis.defensiveThird / lossAnalysis.total) * 100
    : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="flex min-w-0 flex-col gap-3">
        <TeamGlobalFilterBar />
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Data coverage</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-[11px] text-muted-foreground">
            <p><strong className="text-foreground">{analysis.matches}</strong> played matches in scope.</p>
            <p>{lossAnalysis.located} of {lossAnalysis.total} sequence losses have an exact location.</p>
            <p>{analysis.recovery.withLocation} of {analysis.recovery.recoveries} recoveries have an exact location.</p>
            <p>{analysis.coverage.concededWithCause} of {analysis.concession.goals} goals conceded have a tagged cause.</p>
            {analysis.recovery.duplicateRows > 0 ? <p>{analysis.recovery.duplicateRows} duplicate regain rows counted once.</p> : null}
            <p className="pt-1">Only our team is analysed. Missing locations, outcomes and causes are excluded from the relevant visual rather than estimated.</p>
          </CardContent>
        </Card>
      </aside>

      <main className="flex min-w-0 flex-col gap-4">
        <Panel title="Defensive overview" source="derived" note="Decision-useful outcomes from our tagged losses, recoveries and goals conceded. Rates use only their stated denominator.">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Possession losses" value={fmt(lossAnalysis.total)} hint={`${lossAnalysis.withoutLocation} without location`} />
            <Stat label="Lost in our third" value={fmt(lossAnalysis.defensiveThird)} hint={pct(defensiveThirdShare)} />
            <Stat label="Recovered after loss" value={fmt(response?.recovered)} hint={pct(response?.recoveryRate)} />
            <Stat label="Ball recoveries" value={fmt(analysis.recovery.recoveries)} hint={`${analysis.recovery.attackingThird} in final third`} />
            <Stat label="Goals conceded" value={fmt(analysis.concession.goals)} hint={`${analysis.concession.causeNotTagged} cause not tagged`} />
          </div>
        </Panel>

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <Panel title="Loss pressure map" source="derived" note="Exact end point of each possession the sequence engine classifies as lost. Our goal is left.">
            <LossPressureMap points={lossAnalysis.points} roster={roster} />
          </Panel>
          <Panel title="How possession breaks down" source="derived" note="The sequence-ending reason, read directly from the canonical sequence engine. Unsuccessful actions are split by their tagged action type.">
            <Bars rows={lossAnalysis.byReason.map((row) => ({ ...row, hint: pct((row.count / Math.max(lossAnalysis.total, 1)) * 100) }))} />
          </Panel>
        </div>

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <Panel title="Players losing possession" source="derived" note="Known roster players only. Deleted or unknown players stay in team totals but never appear in this ranking.">
            {knownPlayerLosses.length === 0 ? <Empty>No current roster player is linked to a loss in this scope.</Empty> : (
              <div className="space-y-2">
                {knownPlayerLosses.slice(0, 12).map((row) => {
                  const player = roster.get(row.playerId);
                  return (
                    <div key={row.playerId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border/60 p-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{player?.jersey_number ? `${player.jersey_number} · ` : ""}{player?.full_name}</div>
                        <div className="truncate text-[11px] text-muted-foreground">Main route: {row.leadingReason} · Our third {row.defensiveThird} · Middle {row.middleThird} · Final third {row.finalThird}</div>
                      </div>
                      <div className="shrink-0 text-right"><div className="text-lg font-semibold tabular-nums">{row.losses}</div><div className="text-[10px] text-muted-foreground">losses</div></div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
          <Panel title="Defensive response after loss" source="derived" note="What was tagged before our next on-ball action. No opponent action or pressure is inferred.">
            <Bars rows={lossAnalysis.byOutcome.map((row) => ({ ...row, hint: pct((row.count / Math.max(lossAnalysis.total, 1)) * 100) }))} />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Stat label="Losses measured" value={fmt(lossAnalysis.total)} />
              <Stat label="Recovered" value={fmt(response?.recovered)} hint={pct(response?.recoveryRate)} />
            </div>
          </Panel>
        </div>

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <Panel title="Where we regain the ball" source="derived" note="Exact tagged recovery point, split by pitch third. A duplicate regain is counted once.">
            <RecoveryThirdMap thirds={analysis.thirds} />
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {analysis.recovery.byThird.map((row) => <Stat key={row.third} label={row.label} value={fmt(row.recoveries)} hint={pct(row.recoveryShare)} />)}
            </div>
          </Panel>
          <Panel title="Defensive actions by location" source="tagged" note="Choose one action family. Outcome rates exclude untagged results from their denominator.">
            <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <Select value={mapKey} onValueChange={setMapKey}>
                <SelectTrigger className="h-8 min-w-0 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{MAP_KEYS.map((entry) => <SelectItem key={entry.key} value={entry.key}>{entry.label}</SelectItem>)}</SelectContent>
              </Select>
              {selectedMap.missing > 0 ? <Badge variant="outline" className="shrink-0">{selectedMap.missing} unlocated</Badge> : null}
            </div>
            <ActionPointMap points={selectedMap.points} emptyText={`No located ${selectedMap.label.toLowerCase()}.`} />
            <ActionMapLegend note={selectedMap.totals ? `${selectedMap.totals.successful} won · ${selectedMap.totals.unsuccessful} lost · ${selectedMap.totals.undecided} not tagged` : undefined} />
          </Panel>
        </div>

        <Panel title="Pressing height & second balls" source="tagged" note="Where we win the ball back (high press = final third, mid-block = middle third, deep = our third), how often we win the first aerial contact, and what happens to the second ball. Rates use decided outcomes only.">
          <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
            <Stat label="High-press regains" value={fmt(analysis.recovery.attackingThird)} hint={pct(analysis.recovery.byThird.find((r) => r.third === "attacking")?.recoveryShare ?? null)} />
            <Stat label="Mid-block regains" value={fmt(analysis.recovery.middleThird)} hint={pct(analysis.recovery.byThird.find((r) => r.third === "middle")?.recoveryShare ?? null)} />
            <Stat label="Deep regains" value={fmt(analysis.recovery.defensiveThird)} hint={pct(analysis.recovery.byThird.find((r) => r.third === "defensive")?.recoveryShare ?? null)} />
            <Stat label="First contact (aerials)" value={pct(analysis.aerials.accuracy)} hint={`${analysis.aerials.successful} of ${analysis.aerials.decided} won`} />
            <Stat label="Second balls won" value={pct(analysis.secondBalls.totals.accuracy)} hint={`${analysis.secondBalls.totals.successful} of ${analysis.secondBalls.totals.decided} decided`} />
            <Stat label="Second balls tagged" value={fmt(analysis.secondBalls.totals.attempts)} hint={analysis.secondBalls.withoutLocation > 0 ? `${analysis.secondBalls.withoutLocation} unlocated` : undefined} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium">Where second balls landed</div>
              <ActionPointMap points={analysis.secondBalls.points} emptyText="No located second ball has been tagged yet. Tag “Second ball” in the tagging screen to fill this map." />
              <ActionMapLegend note={`${analysis.secondBalls.totals.successful} won · ${analysis.secondBalls.totals.unsuccessful} lost · ${analysis.secondBalls.totals.undecided} not tagged`} />
            </div>
            <div>
              <div className="mb-2 text-xs font-medium">Second balls by third</div>
              <Bars rows={analysis.secondBalls.byThird.filter((r) => r.count > 0).map((r) => ({ key: r.third, label: r.label, count: r.count, hint: `${r.won} won · ${r.lost} lost` }))} />
              {analysis.secondBalls.byThird.every((r) => r.count === 0) ? <Empty>No located second balls in this scope.</Empty> : null}
            </div>
          </div>
        </Panel>

        <Panel title="Pressing territory" source="derived" note="Where our own tagged work happens. These are honest proxies from our events only — not PPDA or Field Tilt, which need opponent passes we do not tag. Opponent half = beyond the halfway line (we attack right).">
          <div className="grid gap-2 sm:grid-cols-3">
            <Stat label="Regains in opponent half" value={fmt(analysis.pressing.oppHalfRegains)} hint={`${analysis.pressing.oppHalfRegainsPerMatch ?? "—"} per match · ${pct(analysis.pressing.oppHalfRegainShare)} of located regains`} />
            <Stat label="Defensive actions in opponent half" value={fmt(analysis.pressing.oppHalfDefensiveActions)} hint={`${pct(analysis.pressing.oppHalfDefensiveShare)} of located defensive actions`} />
            <Stat label="Our actions in final third" value={fmt(analysis.pressing.finalThirdActions)} hint={`${pct(analysis.pressing.finalThirdActionShare)} of ${analysis.pressing.locatedActions} located actions`} />
          </div>
        </Panel>

        {scoped?.flank ? <FlankBalancePanel balance={scoped.flank} /> : null}

        <Panel title="Recovery to attack" source="derived" note="What our tagged regain sequences produced; no speed or timing verdict is inferred.">
          {recoveryToAttack ? (
            <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
              <Stat label="Regain sequences" value={fmt(recoveryToAttack.sequences)} />
              <Stat label="Started in our third" value={fmt(recoveryToAttack.startedInDefensiveThird)} />
              <Stat label="Reached final third" value={fmt(recoveryToAttack.reachedFinalThird)} hint={`${pct(recoveryToAttack.toFinalThird)} of ${recoveryToAttack.measurable} measurable`} />
              <Stat label="Produced shot" value={fmt(recoveryToAttack.producedShot)} hint={pct(recoveryToAttack.toShot)} />
              <Stat label="Produced goal" value={fmt(recoveryToAttack.producedGoal)} hint={pct(recoveryToAttack.toGoal)} />
              <Stat label="Unmeasurable reach" value={fmt(recoveryToAttack.sequences - recoveryToAttack.measurable)} />
            </div>
          ) : <Empty>Sequence data is not available for the selected matches.</Empty>}
        </Panel>

        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <Panel title="Conceded-goal routes" source="tagged" note="From the tagged danger origin to the tagged finish point. Missing points are not drawn.">
            <ConcededGoalsMap rows={analysis.concession.rows} />
          </Panel>
          <Panel title="Why goals were conceded" source="tagged" note="Cause is shown exactly as tagged. Missing causes remain Not tagged.">
            <Bars rows={analysis.concession.byCause.filter((row) => row.count > 0).map((row) => ({ key: row.key, label: row.label, count: row.count }))} />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Stat label="Goals conceded" value={fmt(analysis.concession.goals)} />
              <Stat label="Cause not tagged" value={fmt(analysis.concession.causeNotTagged)} />
              <Stat label="Origin tagged" value={fmt(analysis.concession.withOrigin)} />
              <Stat label="Finish tagged" value={fmt(analysis.concession.withFinish)} />
            </div>
          </Panel>
        </div>

        <Panel title="Errors, set-piece fouls and second balls" source="tagged" note="Newer tagging events, counted exactly as tagged. They are not added to any total above. Success rates exclude untagged results.">
          {analysis.extraEvents.every((r) => r.totals.attempts === 0) ? (
            <Empty>None of these events has been tagged in the selected matches yet.</Empty>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {analysis.extraEvents.map((r) => (
                <Stat
                  key={r.type}
                  label={r.label}
                  value={fmt(r.totals.attempts)}
                  hint={r.totals.decided > 0 ? `${r.totals.successful} of ${r.totals.decided} successful` : undefined}
                />
              ))}
            </div>
          )}
        </Panel>

        <DefensiveBenchmarkTrend actionTrends={analysis.trends} lossTrends={lossAnalysis.trends} matches={scoped.matches} labels={matchLabels} />
      </main>
    </div>
  );
}
