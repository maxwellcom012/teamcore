import { analyseFlankBalance, type FlowEvent } from "@/lib/team-game-flow";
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
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import { createTeamStatisticsEngine } from "@/lib/team-statistics";
import { getTeamSequenceDataset } from "@/lib/team-sequences.functions";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import { selectScopedMatchIds } from "@/lib/team-sequence-analysis";
import { toSequenceScope, useTeamFilters } from "@/lib/team-filters";
import {
  analyseDefensivePossessionLoss,
  analyseDefensiveTransitions,
  analyseTeamDefending,
  type DefendEvent,
} from "@/lib/team-defending";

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

  const datasetQ = useQuery({
    queryKey: ["team-statistics", "dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
  });
  const sequenceQ = useQuery({
    queryKey: ["team-sequences-dataset"] as const,
    queryFn: () => getTeamSequenceDataset(),
  });
  const rosterQ = useQuery({
    queryKey: ["players", "list", { status: "all", pageSize: 200 }] as const,
    queryFn: () => listPlayers({ data: { status: "all", page: 1, pageSize: 200 } }),
  });

  const engine = useMemo(
    () => (datasetQ.data ? createTeamStatisticsEngine(datasetQ.data) : null),
    [datasetQ.data],
  );
  const scoped = useMemo(() => {
    if (!engine) return null;
    const context = engine.getContext(filters);
    return {
      analysis: analyseTeamDefending(context.events as unknown as DefendEvent[], context.totalMatches),
      matches: context.matches,
      flank: analyseFlankBalance(context.events as unknown as FlowEvent[]),
    };
  }, [engine, filters]);
  const built = useMemo(
    () => (sequenceQ.data ? buildSequenceDataset(sequenceQ.data) : null),
    [sequenceQ.data],
  );
  const sequenceAnalysis = useMemo(() => {
    if (!built || !sequenceQ.data || !scoped) return null;
    const matchIds = new Set(selectScopedMatchIds(sequenceQ.data.matches, toSequenceScope(filters)));
    const sequences = built.sequences.filter((sequence) => sequence.match_id && matchIds.has(sequence.match_id));
    const events = sequenceQ.data.events.filter((event) => matchIds.has(event.match_id));
    return {
      transition: analyseTeamTransitions(
        sequences,
        events as unknown as TransitionEvent[],
        scoped.analysis.matches,
      ),
      recoveryToAttack: analyseDefensiveTransitions(sequences),
    };
  }, [built, sequenceQ.data, scoped, filters]);
  const roster = useMemo(
    () => new Map(((rosterQ.data?.rows ?? []) as RosterPlayer[]).map((player) => [player.id, player])),
    [rosterQ.data],
  );
  const matchLabels = useMemo(() => buildMatchLabels(scoped?.matches ?? []), [scoped]);
  const lossAnalysis = useMemo(
    () => analyseDefensivePossessionLoss(sequenceAnalysis?.transition.defensive.rows ?? []),
    [sequenceAnalysis],
  );

  if (datasetQ.isLoading || sequenceQ.isLoading) return <LoadingRows rows={6} />;
  const error = datasetQ.error ?? sequenceQ.error;
  if (error) {
    return (
      <ErrorState
        message={(error as Error).message}
        reset={() => {
          datasetQ.refetch();
          sequenceQ.refetch();
        }}
      />
    );
  }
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

        <DefensiveBenchmarkTrend actionTrends={analysis.trends} lossTrends={lossAnalysis.trends} matches={scoped.matches} labels={matchLabels} />
      </main>
    </div>
  );
}
