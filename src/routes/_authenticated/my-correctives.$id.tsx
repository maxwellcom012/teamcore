import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, CheckCircle2 } from "lucide-react";
import { SlideToComplete } from "@/components/corrective/slide-to-complete";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { qk } from "@/lib/query-keys";
import {
  getAssignment,
  markProgress,
  type CorrectiveProgressStatus,
} from "@/lib/corrective.functions";

export const Route = createFileRoute("/_authenticated/my-correctives/$id")({
  component: MyAssignmentDetail,
});

function MyAssignmentDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: qk.corrective.assignment(id),
    queryFn: () => getAssignment({ data: { id } }),
  });
  const mark = useMutation({
    mutationFn: (v: { progress_id: string; status: CorrectiveProgressStatus }) =>
      markProgress({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.corrective.all });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <LoadingRows rows={6} />;
  if (q.error) return <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />;
  if (!q.data) return null;
  const a = q.data;

  const groups = new Map<string, typeof a.progress>();
  for (const p of a.progress) {
    const key = `Week ${p.week} · Day ${p.day}`;
    const g = groups.get(key) ?? [];
    g.push(p);
    groups.set(key, g);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title={a.program_name}
        description={`${a.start_date} → ${a.end_date ?? "—"}`}
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link to="/my-correctives"><ChevronLeft className="mr-1.5 h-4 w-4" /> Back</Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="capitalize">{a.status.replace("_", " ")}</Badge>
        <Badge>{a.completion_pct.toFixed(0)}% complete</Badge>
        {a.is_overdue && <Badge className="bg-destructive text-destructive-foreground">overdue</Badge>}
      </div>

      {Array.from(groups.entries()).map(([key, list]) => (
        <Card key={key}>
          <CardHeader><CardTitle className="text-sm">{key}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            {list.map((p) => (
              <div key={p.id} className="flex flex-col gap-3 rounded-md border border-border/60 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
                  {p.image_url ? (
                    <img
                      src={p.image_url}
                      alt={p.exercise_name}
                      loading="lazy"
                      className="h-48 w-full shrink-0 rounded-md bg-muted object-contain sm:h-32 sm:w-32"
                    />
                  ) : (
                    <div className="h-48 w-full shrink-0 rounded-md bg-muted sm:h-32 sm:w-32" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-medium">{p.exercise_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {[
                        p.sets ? `${p.sets}×` : null,
                        p.reps ? `${p.reps} reps` : null,
                        p.duration_seconds ? `${p.duration_seconds}s` : null,
                      ].filter(Boolean).join(" · ") || "—"}
                    </div>
                    {p.video_url && (
                      <a
                        href={p.video_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-primary hover:underline"
                      >
                        Watch video
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 sm:w-72">
                  {p.status === "completed" ? (
                    <div className="flex w-full items-center justify-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-medium text-emerald-600">
                      <CheckCircle2 className="h-4 w-4" />
                      Completed
                    </div>
                  ) : (
                    <SlideToComplete
                      loading={mark.isPending && mark.variables?.progress_id === p.id}
                      onComplete={() =>
                        mark.mutate({ progress_id: p.id, status: "completed" })
                      }
                      label="Slide when done"
                    />
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function _Unused() {
  return null;
}
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function StatusBtn({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={`flex h-8 items-center gap-1 rounded-md px-2 text-xs transition ${
        active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"
      }`}
    >
      <Icon className="h-4 w-4" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
