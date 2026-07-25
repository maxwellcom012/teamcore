import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { History, ChevronLeft } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { getMyCorrectiveHistory } from "@/lib/corrective.functions";

export const Route = createFileRoute("/_authenticated/my-correctives/history")({
  component: MyCorrectiveHistory,
});

function MyCorrectiveHistory() {
  const q = useQuery({
    queryKey: qk.corrective.myHistory(),
    queryFn: () => getMyCorrectiveHistory({ data: { limit: 60 } }),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title="Corrective history"
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link to="/my-correctives">
              <ChevronLeft className="mr-1.5 h-4 w-4" /> Back
            </Link>
          </Button>
        }
      />

      {q.isLoading ? (
        <LoadingRows rows={4} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : (q.data ?? []).length === 0 ? (
        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={History}
              title="No past assignments"
              description="Completed and cancelled programs will show up here."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {(q.data ?? []).map((r) => (
            <Link key={r.id} to="/my-correctives/$id" params={{ id: r.id }}>
              <Card className="transition hover:border-primary/40">
                <CardContent className="py-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">{r.program_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.start_date} → {r.end_date ?? "—"}
                      </div>
                    </div>
                    <div className="flex flex-col items-end">
                      <Badge variant="outline" className="capitalize">
                        {r.status.replace("_", " ")}
                      </Badge>
                      <span className="mt-1 font-mono text-xs">{r.completion_pct.toFixed(0)}%</span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${Math.min(100, Math.max(0, r.completion_pct))}%` }}
                    />
                  </div>
                  <div className="mt-2 text-xs text-primary">View details →</div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
