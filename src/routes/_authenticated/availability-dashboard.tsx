import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, Users } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { IntelligenceTabs } from "@/components/layout/intelligence-tabs";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import {
  getSquadAvailabilityDashboard,
  type SquadAvailabilityRow,
} from "@/lib/intelligence.functions";
import type { AvailabilityCategory } from "@/lib/intelligence.shared";
import { AvailabilityCategoryBadge } from "@/components/intelligence/availability-category-badge";
import { RiskIndicatorBadge } from "@/components/intelligence/risk-indicator-badge";

export const Route = createFileRoute("/_authenticated/availability-dashboard")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["players.view", "players.manage", "availability.view", "availability.manage"],
    }),
  component: SquadAvailabilityDashboardPage,
});

const COLUMNS: Array<{ key: AvailabilityCategory; title: string }> = [
  { key: "unavailable", title: "Unavailable" },
  { key: "limited", title: "Limited" },
  { key: "monitor", title: "Monitor" },
  { key: "available", title: "Available" },
];

function SquadAvailabilityDashboardPage() {
  const q = useQuery({
    queryKey: qk.intelligence.availabilityDashboard(),
    queryFn: () => getSquadAvailabilityDashboard(),
  });

  const grouped = useMemo(() => {
    const m: Record<AvailabilityCategory, SquadAvailabilityRow[]> = {
      available: [],
      monitor: [],
      limited: [],
      unavailable: [],
    };
    for (const r of q.data?.rows ?? []) m[r.category].push(r);
    return m;
  }, [q.data]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad · Intelligence"
        title="Squad availability"
        description="Category is the primary output. Score is advisory only."
      />
      <IntelligenceTabs />

      {q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : !q.data ? null : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {COLUMNS.map((c) => (
              <div key={c.key} className="rounded-lg border border-border bg-card px-4 py-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {c.title}
                </div>
                <div className="mt-1 text-2xl font-semibold">{q.data.totals[c.key]}</div>
              </div>
            ))}
          </div>

          {q.data.rows.length === 0 ? (
            <Card>
              <CardContent className="py-8">
                <EmptyState
                  icon={Users}
                  title="No players"
                  description="Add players to see squad availability."
                />
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-4">
              {COLUMNS.map((c) => (
                <Card key={c.key}>
                  <CardHeader className="flex-row items-center gap-2">
                    <Activity className="h-4 w-4 text-primary" />
                    <CardTitle className="text-sm">
                      {c.title} ({grouped[c.key].length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-2">
                    {grouped[c.key].length === 0 ? (
                      <p className="text-xs text-muted-foreground">No players.</p>
                    ) : (
                      grouped[c.key].map((r) => (
                        <Link
                          key={r.player_id}
                          to="/players/$id/intelligence"
                          params={{ id: r.player_id }}
                          className="group flex flex-col gap-1.5 rounded-md border border-border/60 bg-background/60 p-3 text-sm transition hover:border-primary/40 hover:bg-primary/5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium">
                              {r.jersey_number != null ? `#${r.jersey_number} ` : ""}
                              {r.player_name}
                            </span>
                            <AvailabilityCategoryBadge
                              category={r.category}
                              score={r.score}
                              compact
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>{r.primary_position ?? "—"}</span>
                            <span>Score {r.score}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">{r.primary_reason}</p>
                          {r.indicators.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {r.indicators.map((i) => (
                                <RiskIndicatorBadge key={i.key} indicator={i} />
                              ))}
                            </div>
                          )}
                        </Link>
                      ))
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
