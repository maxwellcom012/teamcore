import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EmptyState } from "@/components/common/empty-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  deleteMatchTimeBreakdown,
  getMatchTimeBreakdown,
} from "@/lib/time-breakdown/time-breakdown.functions";
import type { Half, StoredActionRow } from "@/lib/time-breakdown/core/types";
import { HalfTimeline } from "./half-timeline";
import { ActivityDensityChart } from "./activity-density-chart";
import { ActionsSummaryTable } from "./actions-summary-table";
import { ExcelUploadDialog } from "./excel-upload-dialog";

export function TimeBreakdownView({ matchId }: { matchId: string }) {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("match_analysis.manage");

  const { data, isLoading } = useQuery({
    queryKey: qk.matches.timeBreakdown(matchId),
    queryFn: () => getMatchTimeBreakdown({ data: { matchId } }),
  });

  const rows: StoredActionRow[] = data ?? [];
  const half1 = useMemo(() => rows.filter((r) => r.half === 1), [rows]);
  const half2 = useMemo(() => rows.filter((r) => r.half === 2), [rows]);
  const hasExisting = (h: Half) => rows.some((r) => r.half === h);

  const [tab, setTab] = useState<"h1" | "h2" | "full">(
    half1.length ? "h1" : half2.length ? "h2" : "h1",
  );

  const del = useMutation({
    mutationFn: (h: Half) => deleteMatchTimeBreakdown({ data: { matchId, half: h } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.timeBreakdown(matchId) });
      toast.success("Half deleted.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const refresh = () =>
    qc.invalidateQueries({ queryKey: qk.matches.timeBreakdown(matchId) });

  const merged: StoredActionRow[] = useMemo(() => {
    const map = new Map<string, StoredActionRow>();
    for (const r of rows) {
      const existing = map.get(r.action_key);
      if (!existing) {
        map.set(r.action_key, { ...r });
      } else {
        map.set(r.action_key, {
          ...existing,
          total_count: existing.total_count + r.total_count,
          good_count: existing.good_count + r.good_count,
          bad_count: existing.bad_count + r.bad_count,
          timestamps_seconds: [...existing.timestamps_seconds, ...r.timestamps_seconds],
        });
      }
    }
    return Array.from(map.values());
  }, [rows]);

  if (isLoading) {
    return <div className="text-sm text-muted-foreground">Loading…</div>;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="outline">Half 1: {half1.length} actions</Badge>
          <Badge variant="outline">Half 2: {half2.length} actions</Badge>
        </div>
        {canManage && (
          <ExcelUploadDialog
            matchId={matchId}
            defaultHalf={half1.length && !half2.length ? 2 : 1}
            hasExistingForHalf={hasExisting}
            onDone={refresh}
          />
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No time breakdown yet"
          description={
            canManage
              ? "Upload an Excel file (Sheets: Total, Team) for each half to see the tactical timeline."
              : "The analyst hasn't uploaded a time breakdown for this match."
          }
        />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList>
            <TabsTrigger value="h1" disabled={half1.length === 0}>
              First Half
            </TabsTrigger>
            <TabsTrigger value="h2" disabled={half2.length === 0}>
              Second Half
            </TabsTrigger>
            <TabsTrigger value="full" disabled={rows.length === 0}>
              Full Match
            </TabsTrigger>
          </TabsList>

          {(["h1", "h2"] as const).map((k) => {
            const list = k === "h1" ? half1 : half2;
            const halfNum: Half = k === "h1" ? 1 : 2;
            if (list.length === 0) return <TabsContent key={k} value={k} />;
            return (
              <TabsContent key={k} value={k} className="space-y-4">
                <ActivityDensityChart rows={list} />
                <HalfTimeline rows={list} />
                <ActionsSummaryTable rows={list} />
                {canManage && (
                  <div className="flex justify-end">
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="sm" className="text-destructive">
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete Half {halfNum}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete Half {halfNum}?</AlertDialogTitle>
                          <AlertDialogDescription>
                            All imported actions for this half will be removed. You can re-upload
                            the Excel file anytime.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => del.mutate(halfNum)}>
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                )}
              </TabsContent>
            );
          })}

          <TabsContent value="full" className="space-y-4">
            <ActivityDensityChart rows={merged} />
            <ActionsSummaryTable rows={merged} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
