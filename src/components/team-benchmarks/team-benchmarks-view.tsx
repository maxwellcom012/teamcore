import { useMemo, useState } from "react";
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
import { BENCHMARK_GROUPS, buildBenchmarkRows, sortBenchmarkRows } from "@/lib/team-benchmarks";
import { BenchmarkScatter, BenchmarkTopFive } from "./benchmark-charts";

const MINUTES = [90, 180, 450, 900];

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

function formatValue(value: number | null, kind: string, unit?: string) {
  if (value == null || !Number.isFinite(value)) return "Not tagged";
  if (kind === "percent" || unit === "%") return `${value.toFixed(0)}%`;
  return value.toFixed(value < 10 ? 2 : 1);
}

function formatBenchmarkValue(value: { value: number | null; raw: number | null; kind: string; unit?: string } | undefined) {
  if (!value) return "Not tagged";
  const displayed = value.kind === "count" ? value.value : value.raw;
  return formatValue(displayed, value.kind, value.unit);
}

export function TeamBenchmarksView() {
  const { filters } = useTeamFilters();
  const [groupId, setGroupId] = useState(BENCHMARK_GROUPS[5].id);
  const [minimumMinutes, setMinimumMinutes] = useState(90);
  const fetchDataset = useServerFn(getPlayerAnalysisDataset);
  const datasetQ = useQuery({ queryKey: ["player-analysis", "dataset"], queryFn: () => fetchDataset() });
  const engine = useMemo(() => datasetQ.data ? createPlayerAnalysisEngine(datasetQ.data, analysisFilters(filters)) : null, [datasetQ.data, filters]);
  const group = BENCHMARK_GROUPS.find((item) => item.id === groupId) ?? BENCHMARK_GROUPS[5];
  const players = useMemo(() => engine?.analyseAll() ?? [], [engine]);
  const [sortMetric, setSortMetric] = useState(group.metrics[0].id);
  const effectiveSort = group.metrics.some((metric) => metric.id === sortMetric) ? sortMetric : group.metrics[0].id;
  const rows = useMemo(() => sortBenchmarkRows(buildBenchmarkRows(players, group, minimumMinutes), effectiveSort), [players, group, minimumMinutes, effectiveSort]);

  if (datasetQ.isPending) return <LoadingRows rows={7} />;
  if (datasetQ.isError) return <ErrorState message={datasetQ.error instanceof Error ? datasetQ.error.message : "Could not load player data."} reset={() => datasetQ.refetch()} />;

  return (
    <div className="flex flex-col gap-4">
      <TeamGlobalFilterBar />
      <div className="flex flex-wrap items-end gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
        <div className="min-w-[220px] flex-1">
          <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">Position group</label>
          <Select value={group.id} onValueChange={(value) => setGroupId(value as typeof groupId)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{BENCHMARK_GROUPS.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="w-[170px]">
          <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">Minimum minutes</label>
          <Select value={String(minimumMinutes)} onValueChange={(value) => setMinimumMinutes(Number(value))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{MINUTES.map((value) => <SelectItem key={value} value={String(value)}>{value} minutes</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Badge variant="outline">{rows.length} eligible players</Badge>
      </div>

      {rows.length === 0 ? <EmptyState icon={Trophy} title="No eligible players" description="Lower the minutes threshold or change the current filters." /> : <>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Top five · {group.metrics.find((m) => m.id === effectiveSort)?.label}</CardTitle></CardHeader>
            <CardContent><BenchmarkTopFive rows={rows} metricId={effectiveSort} label={group.metrics.find((m) => m.id === effectiveSort)?.label ?? "Metric"} /></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Role profile</CardTitle><p className="text-xs text-muted-foreground">Bubble size represents minutes played.</p></CardHeader>
            <CardContent><BenchmarkScatter rows={rows} group={group} /></CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Position ranking</CardTitle><p className="text-xs text-muted-foreground">Counts are per 90. Percentile rank compares only eligible players in this role group; higher is better.</p></CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader><TableRow><TableHead className="sticky left-0 min-w-[180px] bg-card">Player</TableHead><TableHead>Minutes</TableHead>{group.metrics.map((metric) => <TableHead key={metric.id} className="min-w-[135px] text-right"><button type="button" className="font-medium hover:text-foreground" onClick={() => setSortMetric(metric.id)}>{metric.label}</button></TableHead>)}</TableRow></TableHeader>
              <TableBody>{rows.map((player, index) => <TableRow key={player.id}><TableCell className="sticky left-0 bg-card"><div className="font-medium">{index + 1}. {player.name}</div><div className="text-xs text-muted-foreground">{player.position ?? "Position not set"}</div></TableCell><TableCell className="tabular-nums">{Math.round(player.minutes)}</TableCell>{group.metrics.map((metric) => { const value = player.metrics[metric.id]; return <TableCell key={metric.id} className="text-right"><div className="font-medium tabular-nums">{formatBenchmarkValue(value)}</div>{value?.percentile == null ? <div className="text-[10px] text-muted-foreground">No cohort rank</div> : <div className="mt-1 flex items-center justify-end gap-2"><div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${value.percentile}%` }} /></div><span className="w-6 text-[10px] tabular-nums text-muted-foreground">P{Math.round(value.percentile)}</span></div>}</TableCell>; })}</TableRow>)}</TableBody>
            </Table>
          </CardContent>
        </Card>
      </>}
    </div>
  );
}
