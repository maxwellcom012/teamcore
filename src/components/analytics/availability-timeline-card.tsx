import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarRange } from "lucide-react";
import { format } from "date-fns";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { qk } from "@/lib/query-keys";
import { listPlayerAvailability } from "@/lib/availability.functions";
import { AvailabilityBadge } from "@/components/players/availability-badge";

const STATE_COLORS: Record<string, string> = {
  available: "bg-emerald-500",
  modified_training: "bg-amber-500",
  unavailable: "bg-slate-500",
  injured: "bg-red-500",
  suspended: "bg-violet-500",
};

const STATE_LABEL: Record<string, string> = {
  available: "Available",
  modified_training: "Modified Training",
  unavailable: "Unavailable",
  injured: "Injured",
  suspended: "Suspended",
};

const FILTERS: { label: string; days: number }[] = [
  { label: "30d", days: 30 },
  { label: "60d", days: 60 },
  { label: "90d", days: 90 },
];

export function AvailabilityTimelineCard({ playerId }: { playerId: string }) {
  const [days, setDays] = useState(30);
  const q = useQuery({
    queryKey: qk.availability.list(playerId),
    queryFn: () => listPlayerAvailability({ data: { playerId } }),
  });

  const { segments, distribution } = useMemo(() => {
    const rows = q.data ?? [];
    const now = Date.now();
    const windowMs = days * 86400000;
    const windowStart = now - windowMs;

    const clipped = rows
      .map((r) => {
        const start = new Date(r.effective_from).getTime();
        const end = r.effective_to ? new Date(r.effective_to).getTime() : now;
        return {
          state: r.state,
          source: r.source,
          start: Math.max(start, windowStart),
          end: Math.min(end, now),
          rawStart: start,
        };
      })
      .filter((r) => r.end > r.start)
      .sort((a, b) => a.start - b.start);

    const totalMs = Math.max(1, windowMs);
    const segments = clipped.map((r) => ({
      state: r.state,
      leftPct: ((r.start - windowStart) / totalMs) * 100,
      widthPct: ((r.end - r.start) / totalMs) * 100,
      startLabel: format(new Date(r.rawStart), "PP"),
    }));

    const dist = new Map<string, number>();
    for (const r of clipped) {
      dist.set(r.state, (dist.get(r.state) ?? 0) + (r.end - r.start));
    }
    const distribution = Array.from(dist.entries())
      .map(([state, ms]) => ({
        state,
        days: Math.round(ms / 86400000),
        pct: Math.round((ms / totalMs) * 100),
      }))
      .sort((a, b) => b.days - a.days);

    return { segments, distribution };
  }, [q.data, days]);

  return (
    <Card className="lg:col-span-3">
      <CardHeader className="flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm">Availability timeline</CardTitle>
        </div>
        <div className="flex items-center gap-1">
          {FILTERS.map((f) => (
            <Button
              key={f.days}
              size="sm"
              variant={days === f.days ? "default" : "outline"}
              onClick={() => setDays(f.days)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <LoadingRows rows={3} />
        ) : q.error ? (
          <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
        ) : segments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No availability history in this window.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="relative h-6 w-full overflow-hidden rounded-md border border-border bg-muted/40">
              {segments.map((s, i) => (
                <div
                  key={i}
                  className={`absolute top-0 h-full ${STATE_COLORS[s.state] ?? "bg-slate-400"}`}
                  style={{ left: `${s.leftPct}%`, width: `${Math.max(0.3, s.widthPct)}%` }}
                  title={`${STATE_LABEL[s.state] ?? s.state} · from ${s.startLabel}`}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{days} days ago</span>
              <span>Today</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {distribution.map((d) => (
                <div
                  key={d.state}
                  className="flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1 text-xs"
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-sm ${STATE_COLORS[d.state] ?? "bg-slate-400"}`}
                  />
                  <AvailabilityBadge state={d.state} />
                  <span className="text-muted-foreground">
                    {d.days}d · {d.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
