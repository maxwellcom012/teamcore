import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Dumbbell, History } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { qk } from "@/lib/query-keys";
import { getMyCorrectiveQueue } from "@/lib/corrective.functions";

export const Route = createFileRoute("/_authenticated/my-correctives/")({
  component: MyCorrectivesIndex,
});

function MyCorrectivesIndex() {
  const q = useQuery({
    queryKey: qk.corrective.myQueue,
    queryFn: () => getMyCorrectiveQueue(),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title="My corrective programs"
        description="Complete your assigned exercises. Progress updates automatically."
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link to="/my-correctives/history">
              <History className="mr-1.5 h-4 w-4" /> History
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
              icon={Dumbbell}
              title="No active assignments"
              description="You have no corrective programs assigned right now."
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
                    <div className="text-right">
                      <div className="font-mono text-lg">{r.completion_pct.toFixed(0)}%</div>
                      {r.is_overdue && (
                        <Badge className="bg-destructive text-destructive-foreground">
                          overdue
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${Math.min(100, Math.max(0, r.completion_pct))}%` }}
                    />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
