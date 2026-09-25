import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trophy } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { TeamGlobalFilterBar } from "@/components/team-profile/team-filter-bar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getPlayerAnalysisDataset } from "@/lib/player-analysis.functions";
import { createPlayerAnalysisEngine, type AnalysisFilters } from "@/lib/player-analysis";
import { useTeamFilters } from "@/lib/team-filters";
import { BENCHMARK_GROUPS, PERCENTILE_BANDS, buildBenchmarkRows, sortBenchmarkRows } from "@/lib/team-benchmarks";
import { BenchmarkBars } from "./benchmark-bars";
import { BenchmarkTopFive } from "./benchmark-charts";
import { BenchmarkDevelopment } from "./benchmark-development";
import { BenchmarkRadar } from "./benchmark-radar";
import { BenchmarkQuadrant } from "./benchmark-quadrant";
import { Switch } from "@/components/ui/switch";
import { BenchmarkScorecard } from "./benchmark-scorecard";
import { BenchmarkStrip } from "./benchmark-strip";
import { BAND_CLASS, BAND_TEXT_CLASS, bandOf, formatBenchmarkValue, percentileSentence } from "./format";

const MINUTES = [90, 180, 450, 900];
const SMALL_COHORT = 5;
const MODE_KEY = "shabana_benchmark_mode";

function analysisFilters(filters: ReturnType<typeof useTeamFilters>["filters"]): AnalysisFilters {
  const first = <T,>(value: T | T[] | undefined) => Array.isArray(value) ? value[0] : value;
  return {
    season_id: first(filters.season_id),
    competition_type: first(filters.competition_type),
    official_only: filters.official_only,
    venue_type: filters.home_only ? "home" : filters.away_only ? "away" : first(filters.venue_type) === "home" || first(filters.venue_type) === "away" ? first(filters.venue_type) as "home" | "away" : undefined,
    date_from: filters.date_from,
    date_to: filters.date_to,
    match_ids: filters.match_ids,
  };
}

export function TeamBenchmarksView() {
  const { filters } = useTeamFilters();
  const [groupId, setGroupId] = useState(BENCHMARK_GROUPS[5].id);
  const [minimumMinutes, setMinimumMinutes] = useState(90);
  const [includeSecondary, setIncludeSecondary] = useState(true);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const fetchDataset = useServerFn(getPlayerAnalysisDataset);
  const datasetQ = useQuery({ queryKey: ["player-analysis", "dataset"], queryFn: () => fetchDataset() });
  const engine = useMemo(() => datasetQ.data ? createPlayerAnalysisEngine(datasetQ.data, analysisFilters(filters)) : null, [datasetQ.data, filters]);
  const group = BENCHMARK_GROUPS.find((item) => item.id === groupId) ?? BENCHMARK_GROUPS[5];
  const players = useMemo(() => engine?.analyseAll() ?? [], [engine]);
  const [sortMetric, setSortMetric] = useState(group.metrics[0].id);
  const effectiveSort = group.metrics.some((metric) => metric.id === sortMetric) ? sortMetric : group.metrics[0].id;
  const rows = useMemo(() => sortBenchmarkRows(buildBenchmarkRows(players, group, minimumMinutes, includeSecondary), effectiveSort), [players, group, minimumMinutes, includeSecondary, effectiveSort]);

  const selected = rows.find((row) => row.id === selectedPlayerId) ?? rows[0] ?? null;
  useEffect(() => {
    if (rows.length > 0 && !rows.some((row) => row.id === selectedPlayerId)) setSelectedPlayerId(rows[0].id);
  }, [rows, selectedPlayerId]);

  // Coach view keeps plain figures only; analyst view opens the statistical detail.
  const [analyst, setAnalyst] = useState(false);
  useEffect(() => {
    if (typeof localStorage !== "undefined" && localStorage.getItem(MODE_KEY) === "analyst") setAnalyst(true);
  }, []);
  const chooseMode = (value: boolean) => {
    setAnalyst(value);
    if (typeof localStorage !== "undefined") localStorage.setItem(MODE_KEY, value ? "analyst" : "coach");
  };

  if (datasetQ.isPending) return <LoadingRows rows={7} />;
  if (datasetQ.isError) return <ErrorState message={datasetQ.error instanceof Error ? datasetQ.error.message : "Could not load player data."} reset={() => datasetQ.refetch()} />;

  const sortLabel = group.metrics.find((m) => m.id === effectiveSort)?.label ?? "Metric";
  // Column groups for the table header, in metric order.
  const blockSpans = group.metrics.reduce<{ label: string; count: number }[]>((acc, metric) => {
    const label = metric.block ?? "Metrics";
    const last = acc[acc.length - 1];
    if (last && last.label === label) last.count += 1;
    else acc.push({ label, count: 1 });
    return acc;
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <TeamGlobalFilterBar />
      <div className="grid grid-cols-2 items-end gap-3 rounded-md border border-border/60 bg-muted/30 p-3 sm:flex sm:flex-wrap">
        <div className="col-span-2 min-w-0 flex-1 sm:min-w-[220px]">
          <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">Position group</label>
          <Select value={group.id} onValueChange={(value) => setGroupId(value as typeof groupId)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{BENCHMARK_GROUPS.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="w-full sm:w-[170px]">
          <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">Minimum minutes</label>
          <Select value={String(minimumMinutes)} onValueChange={(value) => setMinimumMinutes(Number(value))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{MINUTES.map((value) => <SelectItem key={value} value={String(value)}>{value} minutes</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch checked={includeSecondary} onCheckedChange={setIncludeSecondary} />
          Include secondary position
        </label>
        <Badge variant="outline">{rows.length} eligible players</Badge>
        {analyst && <Badge variant="outline">Counting metrics shown per 90</Badge>}
        {rows.length > 0 && rows.length < SMALL_COHORT && (
          <Badge variant="secondary">{analyst ? "Small sample — ranks indicative only" : "Few players — figures are a guide"}</Badge>
        )}
        <div className="col-span-2 inline-flex w-full overflow-hidden rounded-md border border-border sm:ml-auto sm:w-auto">
          <button
            type="button"
            onClick={() => chooseMode(false)}
            className={`flex-1 px-3 py-1.5 text-xs sm:flex-none ${analyst ? "text-muted-foreground hover:bg-muted/60" : "bg-primary text-primary-foreground"}`}
          >
            Coach view
          </button>
          <button
            type="button"
            onClick={() => chooseMode(true)}
            className={`flex-1 px-3 py-1.5 text-xs sm:flex-none ${analyst ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted/60"}`}
          >
            Analyst details
          </button>
        </div>
      </div>

      {analyst && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-border/60 bg-card px-3 py-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">How to read the rank</span>
          <span>A rank of 70 means the player is better than 70% of this position group.</span>
          {PERCENTILE_BANDS.map((band) => (
            <span key={band.tone} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${BAND_CLASS[band.tone]}`} />
              {band.label} ({band.min}+)
            </span>
          ))}
        </div>
      )}

      {rows.length === 0 ? <EmptyState icon={Trophy} title="No eligible players" description="Lower the minutes threshold or change the current filters." /> : <>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{group.label} — who did how much</CardTitle>
            <p className="text-xs text-muted-foreground">
              Real totals from the selected matches, longest bar first. Assists are only shown where they were tagged. Click a name to open that player below.
            </p>
          </CardHeader>
          <CardContent>
            <BenchmarkBars rows={rows} group={group} selectedId={selected?.id ?? null} onSelect={setSelectedPlayerId} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{group.label} — quadrant benchmark</CardTitle>
            <p className="text-xs text-muted-foreground">
              Two metrics at once for every eligible player. The group medians split the chart into four areas; top-right is strong on both. Click a player to open them below.
            </p>
          </CardHeader>
          <CardContent>
            <BenchmarkQuadrant rows={rows} group={group} selectedId={selected?.id ?? null} onSelect={setSelectedPlayerId} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">{selected?.name ?? "Player"}</CardTitle>
              <Select value={selected?.id ?? ""} onValueChange={setSelectedPlayerId}>
                <SelectTrigger className="h-8 w-[190px]"><SelectValue placeholder="Select player" /></SelectTrigger>
                <SelectContent>{rows.map((row) => <SelectItem key={row.id} value={row.id}>{row.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {selected && datasetQ.data ? (
              <BenchmarkScorecard
                dataset={datasetQ.data}
                matches={engine?.scope.matches ?? []}
                rows={rows}
                group={group}
                player={selected}
              />
            ) : null}
          </CardContent>
        </Card>

        {analyst && <>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Group benchmark · {group.label}</CardTitle>
            <p className="text-xs text-muted-foreground">
              Every eligible player on one axis per metric. The shaded band is the group's normal range (middle half of the squad), the line is the group median, dot size follows minutes played. Click a dot to load that player below.
            </p>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <BenchmarkStrip rows={rows} group={group} selectedId={selected?.id ?? null} onSelect={setSelectedPlayerId} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Form &amp; development</CardTitle>
            <p className="text-xs text-muted-foreground">
              Recent form against earlier matches for the same metric. Values are minutes-weighted, so a short appearance never counts as much as a full match.
            </p>
          </CardHeader>
          <CardContent>
            {datasetQ.data ? (
              <BenchmarkDevelopment
                dataset={datasetQ.data}
                matches={engine?.scope.matches ?? []}
                rows={rows}
                group={group}
                selectedId={selected?.id ?? null}
                onSelect={setSelectedPlayerId}
              />
            ) : null}
          </CardContent>
        </Card>

        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Top five · {sortLabel}</CardTitle>
              <p className="text-xs text-muted-foreground">Bar length is the rank inside this position group; the number is the actual value.</p>
            </CardHeader>
            <CardContent><BenchmarkTopFive rows={rows} metricId={effectiveSort} label={sortLabel} /></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Player percentile profile</CardTitle>
            </CardHeader>
            <CardContent>{selected ? <BenchmarkRadar player={selected} group={group} /> : null}</CardContent>
          </Card>
        </div>


        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Position ranking</CardTitle>
            <p className="text-xs text-muted-foreground">Counting metrics are per 90. Ranks compare only the eligible players in this role group; higher is better. Click a metric heading to sort, or a row to load that player's profile.</p>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                {blockSpans.length > 1 && (
                  <TableRow>
                    <TableHead className="sticky left-0 bg-card" />
                    <TableHead />
                    {blockSpans.map((span) => (
                      <TableHead key={`${span.label}-${span.count}`} colSpan={span.count} className="border-l border-border/40 text-center text-[10px] uppercase tracking-wider">
                        {span.label}
                      </TableHead>
                    ))}
                  </TableRow>
                )}
                <TableRow>
                  <TableHead className="sticky left-0 min-w-[180px] bg-card">Player</TableHead>
                  <TableHead>Minutes</TableHead>
                  {group.metrics.map((metric) => (
                    <TableHead key={metric.id} className="min-w-[150px] text-right">
                      <button type="button" className="font-medium hover:text-foreground" onClick={() => setSortMetric(metric.id)}>{metric.label}</button>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>

              <TableBody>
                {rows.map((player, index) => (
                  <TableRow
                    key={player.id}
                    className={`cursor-pointer ${selected?.id === player.id ? "bg-muted/40" : ""}`}
                    onClick={() => setSelectedPlayerId(player.id)}
                  >
                    <TableCell className="sticky left-0 bg-card">
                      <div className="font-medium">{index + 1}. {player.name}</div>
                      <div className="text-xs text-muted-foreground">{player.position ?? "Position not set"}{player.viaSecondary ? " · secondary role" : ""}</div>
                    </TableCell>
                    <TableCell className="tabular-nums">{Math.round(player.minutes)}</TableCell>
                    {group.metrics.map((metric) => {
                      const value = player.metrics[metric.id];
                      const band = bandOf(value?.percentile);
                      return (
                        <TableCell key={metric.id} className="text-right" title={percentileSentence(metric.label, value, group.label, rows.length)}>
                          <div className="font-medium tabular-nums">{formatBenchmarkValue(value)}</div>
                          {band == null || value?.percentile == null ? (
                            <div className="text-[10px] text-muted-foreground">No group ranking</div>
                          ) : (
                            <div className="mt-1 flex flex-col items-end gap-1">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                                <div className={`h-full rounded-full ${BAND_CLASS[band.tone]}`} style={{ width: `${value.percentile}%` }} />
                              </div>
                              <span className={`text-[10px] ${BAND_TEXT_CLASS[band.tone]}`}>{band.label}</span>
                            </div>
                          )}
                          {value?.lowSample && <div className="text-[10px] text-muted-foreground">Low sample</div>}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        </>}
      </>}
    </div>
  );
}
