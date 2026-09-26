// Team Profile → Passing Analysis (Phase 8.3).
//
// Read-only consumer. It reuses the Team Statistics engine for the match scope
// (played matches only) and for orientation (we always attack towards +x), then
// runs the shared team-passing aggregation. No calculation lives in this file
// and nothing is written back.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import {
  createTeamStatisticsEngine,
  type TeamStatisticFilters,
} from "@/lib/team-statistics";
import { analyseTeamPassing, type PassAnalysisEvent } from "@/lib/team-passing";
import type { RosterPlayer } from "@/components/matches/squad-picker";

import { Bars, Empty, Panel, Stat, fmt, pct } from "./passing-primitives";
import { PassZoneMap } from "./pass-zone-map";
import { PassFlowMap } from "./pass-flow-map";
import { DangerousPassesMap } from "./dangerous-passes-map";
import { PlayerPassingTable } from "./player-passing-table";
import { PassNetworkMap, type NetworkPlayer } from "./pass-network-map";
import { PassCombinationsTable } from "./pass-combinations-table";
import { useTeamFilters } from "@/lib/team-filters";
import { TeamGlobalFilterBar } from "@/components/team-profile/team-filter-bar";

function shortName(full: string | undefined): string {
  if (!full) return "Unknown";
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Unknown";
  return parts.length === 1 ? parts[0]! : parts[parts.length - 1]!;
}

export function TeamPassingView() {
  const { filters } = useTeamFilters();

  const datasetQ = useQuery({
    queryKey: ["team-statistics", "dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
  });
  const rosterQ = useQuery({
    queryKey: ["players", "list", { status: "all", pageSize: 100 }] as const,
    queryFn: () => listPlayers({ data: { page: 1, pageSize: 100 } }),
  });

  const engine = useMemo(
    () => (datasetQ.data ? createTeamStatisticsEngine(datasetQ.data) : null),
    [datasetQ.data],
  );

  const analysis = useMemo(() => {
    if (!engine) return null;
    const ctx = engine.getContext(filters);
    return analyseTeamPassing(ctx.events as unknown as PassAnalysisEvent[], ctx.totalMatches);
  }, [engine, filters]);

  const roster = useMemo(() => {
    const map = new Map<string, NetworkPlayer>();
    for (const p of (rosterQ.data?.rows ?? []) as RosterPlayer[]) {
      map.set(p.id, {
        id: p.id,
        name: shortName(p.full_name),
        jersey: p.jersey_number ?? null,
      });
    }
    return map;
  }, [rosterQ.data]);


  if (datasetQ.isLoading) return <LoadingRows rows={6} />;
  if (datasetQ.error) {
    return (
      <ErrorState
        message={(datasetQ.error as Error).message}
        reset={() => datasetQ.refetch()}
      />
    );
  }
  if (!analysis) return null;

  const a = analysis;
  const cov = a.coverage;

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* ---------- filters ---------- */}
      <div className="flex flex-col gap-3">
        <TeamGlobalFilterBar />
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">What is included</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-[11px] text-muted-foreground">
            <div>
              <span className="font-medium text-foreground">{a.matches}</span> played matches ·{" "}
              <span className="font-medium text-foreground">{cov.passes}</span> of our passes.
            </div>
            <div>With a start point: {cov.withStart}</div>
            <div>With an end point: {cov.withEnd}</div>
            <div>With a receiver: {cov.withReceiver}</div>
            <div>In a tagged possession: {cov.withPossession}</div>
            {cov.undecided > 0 ? (
              <div>
                {cov.undecided} passes have no result tagged and stay out of every completion
                figure.
              </div>
            ) : null}
            <div className="pt-1">Our team only — no opponent passing is analysed.</div>
          </CardContent>
        </Card>
      </div>

      {/* ---------- analysis ---------- */}
      <div className="flex min-w-0 flex-col gap-4">
        {cov.passes === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Passing Analysis</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              No passes are tagged in the selected matches. Tag a match first — nothing here is
              invented.
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat
                label="Passes"
                value={fmt(a.volume.attempts)}
                hint={a.matches > 0 ? `${fmt(a.volume.attempts / a.matches, 1)} per match` : undefined}
              />
              <Stat label="Completed" value={fmt(a.volume.successful)} />
              <Stat
                label="Completion"
                value={pct(a.volume.accuracy)}
                hint={`${a.volume.decided} passes with a result tagged`}
              />
              <Stat
                label="Progressive"
                value={fmt(a.progression.progressive)}
                hint={`${pct(a.progression.share)} of measurable completed passes`}
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Panel
                title="Pass flow by zone"
                source="derived"
                note="From each zone we pass from, the arrow points to where our completed passes arrive on average. Colour = completion from that zone, thickness = volume."
              >
                <PassFlowMap flow={a.flow} />
              </Panel>
              <Panel
                title="Dangerous passes"
                source="tagged"
                note="Completed passes drawn exactly as tagged: into the box, into the final third, or progressing the ball 15+ units towards goal."
              >
                <DangerousPassesMap passes={a.dangerous} roster={roster} />
              </Panel>
            </div>

            <Panel
              title="Who moves the ball forward"
              source="tagged"
              note="Per-player passing. Click a column to rank. Progression and entries count completed passes with both ends tagged."
            >
              <PlayerPassingTable rows={a.players.filter((r) => roster.has(r.playerId))} roster={roster} />
            </Panel>

            <div className="grid gap-4 xl:grid-cols-2">
              <Panel
                title="Completion by zone"
                source="tagged"
                note="Where we play from. Shading is volume, the big number is completion."
              >
                <PassZoneMap zones={a.zones} />
              </Panel>

              <Panel
                title="Passing network"
                source="derived"
                note="Top 14 passers; links shown for pairs with 2+ passes. Links are tagged passer → receiver. Node positions are each player's average pass origin — a reading aid, not a tagged position or a formation."
              >
                <PassNetworkMap
                  nodes={a.network.nodes.filter((n) => roster.has(n.playerId)).slice(0, 14)}
                  edges={a.network.edges.filter((e) => e.count >= 2 && roster.has(e.from) && roster.has(e.to))}
                  roster={roster}
                />
              </Panel>

              <Panel title="Pass types" source="tagged">
                <div className="flex flex-col gap-2">
                  {a.byType.map((t) => (
                    <div
                      key={t.type}
                      className="flex items-baseline justify-between gap-3 border-b border-border/40 pb-1.5 text-sm last:border-0"
                    >
                      <span>{t.label}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {t.totals.attempts} played · {t.totals.successful} completed ·{" "}
                        {pct(t.totals.accuracy)}
                      </span>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel
                title="Passing channels"
                source="tagged"
                note="The lane the pass was played from, facing the opposition goal."
              >
                <Bars
                  rows={a.channels.map((c) => ({
                    key: c.channel,
                    label: c.label,
                    count: c.attempts,
                    hint: `${pct(c.accuracy)} completed`,
                  }))}
                />
              </Panel>

              <Panel
                title="Direction of progression"
                source="tagged"
                note={`Forward or backward means the ball moved more than ${2.5} units towards or away from goal.`}
              >
                <Bars
                  rows={[
                    { key: "f", label: "Forward", count: a.direction.forward },
                    { key: "s", label: "Sideways", count: a.direction.sideways },
                    { key: "b", label: "Backward", count: a.direction.backward },
                  ]}
                />
                {a.direction.unmeasurable > 0 ? (
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    {a.direction.unmeasurable} passes have no end point tagged, so their direction
                    is unavailable.
                  </p>
                ) : null}
              </Panel>

              <Panel
                title="Build-up, final third and the box"
                source="tagged"
                note="Grouped by the third the pass was played from; entries need both ends tagged."
              >
                <div className="grid grid-cols-2 gap-3">
                  {[a.phases.buildUp, a.phases.middle, a.phases.finalThird].map((p) => (
                    <Stat
                      key={p.label}
                      label={p.label}
                      value={fmt(p.attempts)}
                      hint={`${pct(p.accuracy)} completed`}
                    />
                  ))}
                  <Stat label="Final-third entries" value={fmt(a.phases.finalThirdEntries)} />
                  <Stat
                    label="Passes into the box"
                    value={fmt(a.phases.passesIntoBox)}
                    hint={`${a.phases.boxEntries} from outside the box`}
                  />
                </div>
              </Panel>
            </div>

            <Panel
              title="Most frequent combinations"
              source="tagged"
              note="Passer → receiver as tagged on the event."
            >
              <PassCombinationsTable combinations={a.combinations.filter((c) => roster.has(c.from) && roster.has(c.to))} roster={roster} />
            </Panel>

            <Panel
              title="Passes leading to shots and goals"
              source="derived"
              note="A pass counts when a shot happened later inside the SAME tagged possession. Matches without possession tagging cannot be tested at all."
            >
              {a.shotLinks.linkable === 0 ? (
                <Empty>
                  None of the selected passes belong to a tagged possession, so the link to shots is
                  unavailable. Tagged assists: {a.shotLinks.assists}.
                </Empty>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Passes → shot" value={fmt(a.shotLinks.passesToShot)} />
                  <Stat label="Passes → goal" value={fmt(a.shotLinks.passesToGoal)} />
                  <Stat
                    label="Assists (tagged)"
                    value={fmt(a.shotLinks.assists)}
                    hint="Recorded by the analyst"
                  />
                  <Stat
                    label="Testable passes"
                    value={fmt(a.shotLinks.linkable)}
                    hint={`${a.shotLinks.unlinkable} without possession tagging`}
                  />
                </div>
              )}
            </Panel>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <Badge variant="secondary">Tagged data</Badge> as recorded ·
              <Badge variant="outline">Derived</Badge> computed at read time · missing information
              is shown as unavailable, never estimated.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
