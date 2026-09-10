// Team Profile → Defensive Analysis (Phase 8.6).
//
// Read-only consumer. Match scope and orientation come from the Team Statistics
// engine; recovery-to-attack behaviour comes from the shared Sequence Engine.
// Every number is computed in @/lib/team-defending. Opponent possession is out
// of scope: the opponent only appears as a goal against us.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import { createTeamStatisticsEngine, type TeamStatisticFilters } from "@/lib/team-statistics";
import { getTeamSequenceDataset } from "@/lib/team-sequences.functions";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { selectScopedMatchIds, type TeamSequenceScope } from "@/lib/team-sequence-analysis";
import {
  analyseDefensiveTransitions,
  analyseTeamDefending,
  type DefendEvent,
} from "@/lib/team-defending";
import {
  TeamStatisticsFilterBar,
  type TeamFilterSeasonOption,
} from "@/components/team-statistics/team-statistics-filter-bar";
import { Bars, Empty, Panel, Stat, fmt, pct } from "@/components/team-passing/passing-primitives";

import {
  ActionMapLegend,
  ActionPointMap,
  ConcededGoalsMap,
  DefensiveChannelMap,
  RecoveryThirdMap,
} from "./defensive-maps";

const first = <T,>(v: T | T[] | undefined): T | undefined => (Array.isArray(v) ? v[0] : v);

/** The statistics filters, expressed as the sequence scope (same match set). */
function toSequenceScope(f: TeamStatisticFilters): TeamSequenceScope {
  const scope: TeamSequenceScope = {};
  const season = first(f.season_id);
  if (season) scope.seasonId = season;
  if (f.competition_type) {
    scope.competitionTypes = Array.isArray(f.competition_type)
      ? f.competition_type
      : [f.competition_type];
  }
  const venue = first(f.venue_type);
  if (venue === "home" || venue === "away") scope.venue = venue;
  if (f.home_only) scope.venue = "home";
  if (f.away_only) scope.venue = "away";
  if (f.date_from) scope.dateFrom = f.date_from.slice(0, 10);
  if (f.date_to) scope.dateTo = f.date_to.slice(0, 10);
  if (f.match_ids?.length === 1) scope.matchId = f.match_ids[0];
  return scope;
}

const MAP_KEYS = [
  { key: "all", label: "All defensive actions" },
  { key: "recoveries", label: "Recoveries" },
  { key: "tackle", label: "Tackles" },
  { key: "interception", label: "Interceptions" },
  { key: "clearance", label: "Clearances" },
  { key: "duel", label: "Duels & aerials" },
  { key: "losses", label: "Ball losses" },
] as const;

export function TeamDefendingView() {
  const [filters, setFilters] = useState<TeamStatisticFilters>({});
  const [mapKey, setMapKey] = useState<string>("all");

  const datasetQ = useQuery({
    queryKey: ["team-statistics", "dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
  });
  const sequenceQ = useQuery({
    queryKey: ["team-sequences-dataset"] as const,
    queryFn: () => getTeamSequenceDataset(),
  });
  const seasonsQ = useQuery({ queryKey: qk.seasons, queryFn: () => listSeasons() });

  const engine = useMemo(
    () => (datasetQ.data ? createTeamStatisticsEngine(datasetQ.data) : null),
    [datasetQ.data],
  );

  const analysis = useMemo(() => {
    if (!engine) return null;
    const ctx = engine.getContext(filters);
    return analyseTeamDefending(ctx.events as unknown as DefendEvent[], ctx.totalMatches);
  }, [engine, filters]);

  const built = useMemo(
    () => (sequenceQ.data ? buildSequenceDataset(sequenceQ.data) : null),
    [sequenceQ.data],
  );

  const transitions = useMemo(() => {
    if (!built || !sequenceQ.data) return null;
    const ids = new Set(selectScopedMatchIds(sequenceQ.data.matches, toSequenceScope(filters)));
    return analyseDefensiveTransitions(
      built.sequences.filter((s) => !!s.match_id && ids.has(s.match_id)),
    );
  }, [built, sequenceQ.data, filters]);

  const seasonOptions: TeamFilterSeasonOption[] = useMemo(
    () => (seasonsQ.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    [seasonsQ.data],
  );

  if (datasetQ.isLoading) return <LoadingRows rows={6} />;
  if (datasetQ.error) {
    return (
      <ErrorState message={(datasetQ.error as Error).message} reset={() => datasetQ.refetch()} />
    );
  }
  if (!analysis) return null;

  const a = analysis;
  const t = transitions;
  const selectedMap =
    mapKey === "recoveries"
      ? { label: "Recoveries", points: a.recovery.points, missing: a.recovery.recoveries - a.recovery.withLocation }
      : mapKey === "losses"
        ? { label: "Ball losses", points: a.losses.points, missing: a.losses.total - a.losses.points.length }
        : mapKey === "all"
          ? {
              label: a.allActions.label,
              points: a.allActions.points,
              missing: a.allActions.withoutLocation,
            }
          : (() => {
              const f = a.families.find((x) => x.key === mapKey)!;
              return { label: f.label, points: f.points, missing: f.withoutLocation };
            })();

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* ---------- filters + scope ---------- */}
      <div className="flex flex-col gap-3">
        <TeamStatisticsFilterBar seasons={seasonOptions} value={filters} onChange={setFilters} />
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">What is included</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-[11px] text-muted-foreground">
            <div>
              <span className="font-medium text-foreground">{a.matches}</span> played matches ·{" "}
              <span className="font-medium text-foreground">{a.volume.defensiveActions}</span>{" "}
              defensive actions of ours.
            </div>
            <div>With a location: {a.coverage.actionsWithLocation}</div>
            {a.coverage.actionsWithoutLocation > 0 ? (
              <div>Without a location, kept off the maps: {a.coverage.actionsWithoutLocation}</div>
            ) : null}
            {a.recovery.duplicateRows > 0 ? (
              <div>Same regain tagged twice, counted once: {a.recovery.duplicateRows}</div>
            ) : null}
            <div>
              Goals against us: {a.concession.goals} · with a tagged cause:{" "}
              {a.coverage.concededWithCause}
            </div>
            <div className="pt-1">
              We only analyse ourselves. The opponent appears only as a goal against us, and a
              cause, scorer or route is never inferred when it was not tagged.
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ---------- analysis ---------- */}
      <div className="flex min-w-0 flex-col gap-4">
        {/* volume */}
        <Panel
          title="Defensive volume"
          source="tagged"
          note="How much defensive work we did. Counts only, no judgement of quality."
        >
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label="Defensive actions" value={fmt(a.volume.defensiveActions)} />
            <Stat label="Tackles" value={fmt(a.volume.tackles)} />
            <Stat label="Interceptions" value={fmt(a.volume.interceptions)} />
            <Stat label="Clearances" value={fmt(a.volume.clearances)} />
            <Stat label="Blocks" value={fmt(a.volume.blocks)} />
            <Stat label="Duels" value={fmt(a.volume.duels)} />
            <Stat label="Aerial duels" value={fmt(a.volume.aerials)} />
            <Stat
              label="Recoveries"
              value={fmt(a.volume.recoveries)}
              hint="One row per regain"
            />
            <Stat label="Ball losses" value={fmt(a.volume.losses)} hint="Only when tagged" />
          </div>
        </Panel>

        {/* success */}
        <Panel
          title="Defensive success"
          source="derived"
          note="Only decided outcomes count. Actions whose result was never tagged are shown apart."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="py-1 text-left">Action</th>
                  <th className="py-1 text-right">Attempts</th>
                  <th className="py-1 text-right">Won</th>
                  <th className="py-1 text-right">Lost</th>
                  <th className="py-1 text-right">Result not tagged</th>
                  <th className="py-1 text-right">Success</th>
                </tr>
              </thead>
              <tbody>
                {a.families.map((f) => (
                  <tr key={f.key} className="border-t border-border/50">
                    <td className="py-1.5">{f.label}</td>
                    <td className="py-1.5 text-right tabular-nums">{f.totals.attempts}</td>
                    <td className="py-1.5 text-right tabular-nums">{f.totals.successful}</td>
                    <td className="py-1.5 text-right tabular-nums">{f.totals.unsuccessful}</td>
                    <td className="py-1.5 text-right tabular-nums">{f.totals.undecided}</td>
                    <td className="py-1.5 text-right tabular-nums">{pct(f.totals.accuracy)}</td>
                  </tr>
                ))}
                <tr className="border-t border-border/50">
                  <td className="py-1.5">Ground duels</td>
                  <td className="py-1.5 text-right tabular-nums">{a.duels.attempts}</td>
                  <td className="py-1.5 text-right tabular-nums">{a.duels.successful}</td>
                  <td className="py-1.5 text-right tabular-nums">{a.duels.unsuccessful}</td>
                  <td className="py-1.5 text-right tabular-nums">{a.duels.undecided}</td>
                  <td className="py-1.5 text-right tabular-nums">{pct(a.duels.accuracy)}</td>
                </tr>
                <tr className="border-t border-border/50">
                  <td className="py-1.5">Aerial duels</td>
                  <td className="py-1.5 text-right tabular-nums">{a.aerials.attempts}</td>
                  <td className="py-1.5 text-right tabular-nums">{a.aerials.successful}</td>
                  <td className="py-1.5 text-right tabular-nums">{a.aerials.unsuccessful}</td>
                  <td className="py-1.5 text-right tabular-nums">{a.aerials.undecided}</td>
                  <td className="py-1.5 text-right tabular-nums">{pct(a.aerials.accuracy)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>

        {/* maps */}
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel
            title="Defensive actions map"
            source="tagged"
            note="Pick the family to draw. Only actions with a tagged location appear."
          >
            <div className="mb-3 flex items-center gap-2">
              <Select value={mapKey} onValueChange={setMapKey}>
                <SelectTrigger className="h-8 w-[220px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MAP_KEYS.map((m) => (
                    <SelectItem key={m.key} value={m.key} className="text-xs">
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedMap.missing > 0 ? (
                <Badge variant="outline">{selectedMap.missing} without a location</Badge>
              ) : null}
            </div>
            <ActionPointMap
              points={selectedMap.points}
              emptyText={`No ${selectedMap.label.toLowerCase()} with a tagged location.`}
            />
            <ActionMapLegend />
          </Panel>

          <Panel
            title="Defensive channels"
            source="derived"
            note="Lane of each located action, in our attacking orientation (our goal is on the left)."
          >
            <DefensiveChannelMap channels={a.channels} />
          </Panel>

          <Panel
            title="Where we win the ball back"
            source="derived"
            note="Recoveries by third. A regain tagged twice is counted once."
          >
            <RecoveryThirdMap thirds={a.thirds} />
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <Stat
                label="Defensive third"
                value={fmt(a.recovery.defensiveThird)}
                hint={pct(a.recovery.byThird[0]?.recoveryShare ?? null)}
              />
              <Stat
                label="Middle third"
                value={fmt(a.recovery.middleThird)}
                hint={pct(a.recovery.byThird[1]?.recoveryShare ?? null)}
              />
              <Stat
                label="Final third"
                value={fmt(a.recovery.attackingThird)}
                hint={pct(a.recovery.byThird[2]?.recoveryShare ?? null)}
              />
            </div>
          </Panel>

          <Panel
            title="Defensive-third recovery patterns"
            source="derived"
            note="Which lane we regain the ball in, inside our own third."
          >
            <Bars
              rows={a.recovery.defensiveThirdByChannel.map((c) => ({
                key: c.channel,
                label: c.label,
                count: c.count,
              }))}
            />
          </Panel>
        </div>

        {/* recovery to attack */}
        <Panel
          title="Recovery to attack"
          source="derived"
          note="Sequences the engine classified as starting from a regain or a transition. No timing verdict is used."
        >
          {t ? (
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
              <Stat label="Transition sequences" value={fmt(t.sequences)} />
              <Stat label="From a regain" value={fmt(t.fromRegain)} />
              <Stat label="Started in our third" value={fmt(t.startedInDefensiveThird)} />
              <Stat
                label="Reached the final third"
                value={fmt(t.reachedFinalThird)}
                hint={`${pct(t.toFinalThird)} of ${t.measurable} measurable`}
              />
              <Stat label="Produced a shot" value={fmt(t.producedShot)} hint={pct(t.toShot)} />
              <Stat label="Produced a goal" value={fmt(t.producedGoal)} hint={pct(t.toGoal)} />
            </div>
          ) : sequenceQ.isLoading ? (
            <LoadingRows rows={3} />
          ) : (
            <Empty>Sequence data is not available for the selected matches.</Empty>
          )}
        </Panel>

        {/* concession */}
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel
            title="Conceded goals"
            source="tagged"
            note="From where the danger started to where the finish came from. Only tagged points are drawn."
          >
            <ConcededGoalsMap rows={a.concession.rows} />
          </Panel>

          <Panel
            title="Concession causes"
            source="tagged"
            note="Read literally from the tag. A goal with no tagged cause stays in Not tagged."
          >
            <Bars
              rows={a.concession.byCause
                .filter((c) => c.count > 0)
                .map((c) => ({ key: c.key, label: c.label, count: c.count }))}
            />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Stat label="Goals against us" value={fmt(a.concession.goals)} />
              <Stat label="Cause not tagged" value={fmt(a.concession.causeNotTagged)} />
              <Stat
                label="Lane tagged"
                value={fmt(a.concession.withTaggedLane)}
                hint={`${a.concession.withDerivedLane} derived from the origin point`}
              />
              <Stat
                label="Scorer tagged"
                value={fmt(a.concession.scorerTagged)}
                hint="Never inferred"
              />
            </div>
          </Panel>
        </div>

        {a.concession.rows.length > 0 ? (
          <Panel
            title="Every goal against us"
            source="tagged"
            note="One row per conceded goal, exactly as tagged."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left">Minute</th>
                    <th className="py-1 text-left">Cause</th>
                    <th className="py-1 text-left">Lane</th>
                    <th className="py-1 text-left">Scorer</th>
                    <th className="py-1 text-left">Location</th>
                  </tr>
                </thead>
                <tbody>
                  {a.concession.rows.map((r) => (
                    <tr key={r.id} className="border-t border-border/50">
                      <td className="py-1.5 tabular-nums">
                        {r.minute == null ? "Not tagged" : `${r.minute}'`}
                      </td>
                      <td className="py-1.5">
                        {r.cause
                          ? a.concession.byCause.find((c) => c.key === r.cause)?.label
                          : "Not tagged"}
                      </td>
                      <td className="py-1.5">
                        {r.lane.channel
                          ? `${a.channels.find((c) => c.channel === r.lane.channel)?.label}${
                              r.lane.source === "derived" ? " (derived)" : ""
                            }`
                          : "Not tagged"}
                      </td>
                      <td className="py-1.5">{r.scorer ?? "Not tagged"}</td>
                      <td className="py-1.5 text-muted-foreground">
                        {r.origin && r.finish
                          ? "Origin and finish"
                          : r.finish
                            ? "Finish only"
                            : r.origin
                              ? "Origin only"
                              : "Not tagged"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : null}

        {/* trends */}
        <Panel
          title="Match by match"
          source="derived"
          note="Defensive work, regains, losses and goals against us per match."
        >
          {a.trends.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left">Match</th>
                    <th className="py-1 text-right">Defensive actions</th>
                    <th className="py-1 text-right">Recoveries</th>
                    <th className="py-1 text-right">Losses</th>
                    <th className="py-1 text-right">Tackle success</th>
                    <th className="py-1 text-right">Conceded</th>
                  </tr>
                </thead>
                <tbody>
                  {a.trends.map((row, i) => (
                    <tr key={row.matchId} className="border-t border-border/50">
                      <td className="py-1.5">{`Match ${i + 1}`}</td>
                      <td className="py-1.5 text-right tabular-nums">{row.defensiveActions}</td>
                      <td className="py-1.5 text-right tabular-nums">{row.recoveries}</td>
                      <td className="py-1.5 text-right tabular-nums">{row.losses}</td>
                      <td className="py-1.5 text-right tabular-nums">{pct(row.tackleSuccess)}</td>
                      <td className="py-1.5 text-right tabular-nums">{row.conceded}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No defensive action is tagged in the selected matches.</Empty>
          )}
        </Panel>
      </div>
    </div>
  );
}
