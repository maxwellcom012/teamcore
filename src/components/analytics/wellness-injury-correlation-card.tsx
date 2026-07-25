import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { getPlayerWellnessInjuryCorrelation } from "@/lib/analytics.functions";
import { InjurySeverityBadge } from "@/components/injuries/injury-badges";

export function WellnessInjuryCorrelationCard({ playerId }: { playerId: string }) {
  const q = useQuery({
    queryKey: qk.analytics.correlation(playerId, 90),
    queryFn: () => getPlayerWellnessInjuryCorrelation({ data: { playerId, windowDays: 90 } }),
  });

  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm">Wellness &amp; injury correlation (90d)</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <LoadingRows rows={3} />
        ) : q.error ? (
          <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
        ) : !q.data ? null : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Metric label="Avg wellness" value={q.data.avg_wellness ?? "—"} />
              <Metric label="Red-flag days" value={q.data.red_flag_days} tone="danger" />
              <Metric label="Injury events" value={q.data.injury_events.length} />
              <Metric
                label="Red flags before injury"
                value={q.data.red_flags_before_injury}
                tone={q.data.red_flags_before_injury > 0 ? "warn" : undefined}
              />
            </div>

            {q.data.injury_events.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No injuries in this window — informational only.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {q.data.injury_events.map((i) => (
                  <li
                    key={i.id}
                    className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{i.injury_type}</span>
                      <InjurySeverityBadge severity={i.severity} />
                      <span className="text-xs text-muted-foreground">{i.injured_on}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground">Prior 3d avg:</span>
                      <Badge variant="outline">{i.preceding_avg ?? "—"}</Badge>
                      {i.preceding_red_flags > 0 && (
                        <Badge
                          variant="outline"
                          className="gap-1 bg-red-500/10 text-red-600 border-red-500/30"
                        >
                          <AlertTriangle className="h-3 w-3" />
                          {i.preceding_red_flags} red day{i.preceding_red_flags === 1 ? "" : "s"}
                        </Badge>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              Informational analytics only — not a clinical predictor. Red flag = wellness score
              below the amber threshold.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "ok" | "warn" | "danger";
}) {
  const cls =
    tone === "ok"
      ? "text-emerald-600"
      : tone === "warn"
        ? "text-amber-600"
        : tone === "danger"
          ? "text-red-600"
          : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`mt-1 text-lg font-semibold ${cls}`}>{value}</div>
    </div>
  );
}
