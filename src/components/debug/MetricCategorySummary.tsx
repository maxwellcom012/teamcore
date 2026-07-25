// Phase 10D — Developer Debug Panel

export interface MetricCategorySummaryProps {
  metricsByCategory: Record<string, number>;
}

export function MetricCategorySummary({
  metricsByCategory,
}: MetricCategorySummaryProps) {
  const entries = Object.entries(metricsByCategory).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">No metrics categorized.</p>
    );
  }
  const total = entries.reduce((acc, [, n]) => acc + n, 0);
  return (
    <ul className="flex flex-col gap-1.5">
      {entries.map(([category, count]) => {
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          <li key={category} className="flex flex-col gap-0.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium">{category}</span>
              <span className="font-mono text-muted-foreground">
                {count} · {pct}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
