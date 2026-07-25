// Phase 10D — Developer Debug Panel

import type { PipelineSummary } from "@/lib/workspace/debug/pipeline-summary";

export interface PipelineSummaryViewProps {
  summary: PipelineSummary;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-col rounded-md border border-border bg-background/50 px-3 py-2">
      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="font-mono text-sm font-semibold">{value}</span>
    </div>
  );
}

export function PipelineSummaryView({ summary }: PipelineSummaryViewProps) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      <Stat label="Events" value={summary.eventCount} />
      <Stat label="Possessions" value={summary.possessionCount} />
      <Stat label="Metrics" value={summary.metricCount} />
      <Stat label="Findings" value={summary.findingCount} />
      <Stat label="Insights" value={summary.insightCount} />
      <Stat label="Profiles" value={summary.profileCount} />
      <Stat label="Report sections" value={summary.reportSectionCount} />
      <Stat label="Documents" value={summary.documentCount} />
      <Stat label="Total duration (ms)" value={summary.totalDuration} />
    </div>
  );
}
