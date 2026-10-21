// Team Profile → Team Intelligence (Phase 8.9).
//
// Read-only. Nothing is calculated here and nothing is generated: the page
// reads the completed Team Statistics / Passing / Attacking / Defending /
// Transition / Set Piece analyses and the Sequence Engine, and renders the
// patterns @/lib/team-intelligence found in them, each with its evidence,
// value, sample size, matches and data-quality status.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { useTeamAnalysis } from "@/hooks/use-team-analysis";
import { createTeamStatisticsEngine, type TeamStatisticFilters } from "@/lib/team-statistics";
import { getTeamSequenceDataset } from "@/lib/team-sequences.functions";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import {
  analyseTeamSequences,
  selectScopedMatchIds,
  type TeamSequenceScope,
} from "@/lib/team-sequence-analysis";
import { analyseTeamPassing, type PassAnalysisEvent } from "@/lib/team-passing";
import {
  analyseAttackingSequences,
  analyseTeamAttacking,
  type AttackEvent,
} from "@/lib/team-attacking";
import { analyseTeamDefending, type DefendEvent } from "@/lib/team-defending";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import { analyseTeamSetPieces, type SetPieceEvent } from "@/lib/team-set-pieces";
import {
  buildTeamIntelligence,
  type PatternQuality,
  type TeamPattern,
} from "@/lib/team-intelligence";
import { Empty, Panel, Stat } from "@/components/team-passing/passing-primitives";
import { useTeamFilters, toSequenceScope } from "@/lib/team-filters";
import { TeamGlobalFilterBar } from "@/components/team-profile/team-filter-bar";

const ALL = "__all__";

const first = <T,>(v: T | T[] | undefined): T | undefined => (Array.isArray(v) ? v[0] : v);


const QUALITY_BADGE: Record<PatternQuality, string> = {
  reliable: "Reliable sample",
  limited_sample: "Limited sample",
  insufficient_data: "Insufficient data",
};

function PatternCard({ p }: { p: TeamPattern }) {
  const numeric = Number.parseFloat(p.metricValue.replace(/[^0-9.-]/g, ""));
  const isPercent = p.metricValue.includes("%") && Number.isFinite(numeric);
  return (
    <article className="flex flex-col gap-2 rounded-lg border border-border/60 bg-card/40 p-3">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{p.lead}</p>
          <h3 className="truncate text-sm font-semibold">{p.title}</h3>
        </div>
        <Badge variant={p.quality === "reliable" ? "secondary" : "outline"} className="shrink-0">
          {QUALITY_BADGE[p.quality]}
        </Badge>
      </header>

      <dl className="grid grid-cols-2 gap-3 text-[11px] sm:grid-cols-3">
        <div className="col-span-2 rounded-md bg-muted/40 p-3 sm:col-span-1">
          <dt className="text-muted-foreground">{p.metricLabel}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{p.metricValue}</dd>
          {isPercent && <Progress value={Math.max(0, Math.min(100, numeric))} className="mt-2 h-1.5" />}
        </div>
        <div>
          <dt className="text-muted-foreground">Sample size</dt>
          <dd className="font-semibold tabular-nums">
            {p.sample} <span className="font-normal text-muted-foreground">{p.sampleLabel}</span>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Matches included</dt>
          <dd className="font-semibold tabular-nums">{p.matches}</dd>
        </div>
      </dl>

      <p className="text-xs text-muted-foreground">{p.dataQuality}</p>
      <p className="border-t border-border/50 pt-2 text-[11px] text-muted-foreground">Source: {p.evidence}</p>
    </article>
  );
}

export function TeamIntelligenceView({
  showFilterBar = true,
  compact = false,
  maxPatterns,
}: {
  showFilterBar?: boolean;
  compact?: boolean;
  maxPatterns?: number;
} = {}) {
  const { filters } = useTeamFilters();
  const [quality, setQuality] = useState<string>(ALL);

  const datasetQ = useTeamAnalysis("intelligence", filters);
  const report = datasetQ.data?.result ?? null;

  if (datasetQ.isLoading) return <LoadingRows rows={6} />;
  if (datasetQ.error) {
    return (
      <ErrorState message={(datasetQ.error as Error).message} reset={() => datasetQ.refetch()} />
    );
  }
  if (!report) return null;

  const effectiveQuality = compact ? "reliable" : quality;
  let remaining = maxPatterns ?? Number.POSITIVE_INFINITY;
  const groups = report.groups
    .map((g) => ({
      ...g,
      patterns:
        effectiveQuality === ALL
          ? g.patterns
          : g.patterns.filter((p) => p.quality === effectiveQuality),
    }))
    .filter((g) => g.patterns.length > 0)
    .map((g) => {
      const take = Math.max(0, Math.min(g.patterns.length, remaining));
      remaining -= take;
      return { ...g, patterns: g.patterns.slice(0, take) };
    })
    .filter((g) => g.patterns.length > 0);

  return (
    <div className="flex flex-col gap-4">
      {showFilterBar && <TeamGlobalFilterBar />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Matches in scope" value={String(report.matches)} />
        <Stat
          label="Reliable patterns"
          value={String(report.counts.reliable)}
          hint="Sample large enough to read"
        />
        <Stat
          label="Limited sample"
          value={String(report.counts.limited_sample)}
          hint="A tendency, not a settled pattern"
        />
        <Stat
          label="Insufficient data"
          value={String(report.counts.insufficient_data)}
          hint="Reported, never guessed"
        />
      </div>

      {!compact && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Method and data coverage</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-xs text-muted-foreground">Deterministic observations from existing analysis engines. No generated tactical conclusions.</p>
            <div className="max-w-xs">
              <Select value={quality} onValueChange={setQuality}>
                <SelectTrigger>
                  <SelectValue placeholder="All patterns" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All patterns</SelectItem>
                  <SelectItem value="reliable">Reliable sample only</SelectItem>
                  <SelectItem value="limited_sample">Limited sample only</SelectItem>
                  <SelectItem value="insufficient_data">Insufficient data only</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      )}

      {groups.length === 0 ? (
        <Panel title="Patterns" source="derived">
          <Empty>Nothing tagged in this scope matches the selected data-quality level.</Empty>
        </Panel>
      ) : (
        groups.map((g) => (
          <Panel
            key={g.category}
            title={g.label}
            source="derived"
            note="Read from the existing analysis engines"
          >
            <div className="grid gap-3 xl:grid-cols-2">
              {g.patterns.map((p) => (
                <PatternCard key={p.id} p={p} />
              ))}
            </div>
          </Panel>
        ))
      )}
    </div>
  );
}
