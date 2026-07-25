import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Archive, Check, ChevronLeft } from "lucide-react";
import { format } from "date-fns";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { archiveInjury, getInjury, resolveInjury } from "@/lib/injuries.functions";
import { qk } from "@/lib/query-keys";
import { InjurySeverityBadge, InjuryStatusBadge } from "@/components/injuries/injury-badges";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/injuries/$id/")({
  component: InjuryDetailPage,
});

function InjuryDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("injuries.manage");

  const [resolveOpen, setResolveOpen] = useState(false);
  const [returnDate, setReturnDate] = useState(new Date().toISOString().slice(0, 10));
  const [returnNotes, setReturnNotes] = useState("");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.injuries.detail(id),
    queryFn: () => getInjury({ data: { id } }),
  });

  const resolve = useMutation({
    mutationFn: () =>
      resolveInjury({
        data: { id, actual_return_date: returnDate, notes: returnNotes.trim() || null },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.injuries.all });

      qc.invalidateQueries({ queryKey: qk.srpe.all });
      qc.invalidateQueries({ queryKey: qk.injuries.detail(id) });
      qc.invalidateQueries({ queryKey: qk.players.all });
      qc.invalidateQueries({ queryKey: qk.availability.all });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success("Return to play recorded");
      setResolveOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const archive = useMutation({
    mutationFn: () => archiveInjury({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.injuries.all });
      qc.invalidateQueries({ queryKey: qk.injuries.detail(id) });
      qc.invalidateQueries({ queryKey: qk.players.all });
      qc.invalidateQueries({ queryKey: qk.availability.all });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      qc.invalidateQueries({ queryKey: qk.srpe.all });
      toast.success("Injury archived");
      navigate({ to: "/injuries" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <LoadingRows rows={6} />;
  if (error) return <ErrorState message={(error as Error).message} reset={() => refetch()} />;
  if (!data) return null;

  const isOpen = data.status === "active" || data.status === "recovering";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title={data.injury_type}
        description={`${data.player?.full_name ?? "Player"} · ${data.body_area ?? "—"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/injuries">
                <ChevronLeft className="mr-1.5 h-4 w-4" /> All injuries
              </Link>
            </Button>
            {canManage && isOpen && (
              <Button size="sm" onClick={() => setResolveOpen(true)}>
                <Check className="mr-1.5 h-4 w-4" /> Return to play
              </Button>
            )}
            {canManage && (
              <Button asChild variant="outline" size="sm">
                <Link to="/injuries/$id/edit" params={{ id }}>
                  <Pencil className="mr-1.5 h-4 w-4" /> Edit
                </Link>
              </Button>
            )}
            {canManage && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (confirm("Archive this injury?")) archive.mutate();
                }}
              >
                <Archive className="mr-1.5 h-4 w-4" /> Archive
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Overview</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
            <Row label="Injury type" value={data.injury_type} />
            <Row label="Body area" value={data.body_area ?? "—"} />
            <Row label="Side" value={data.body_side} />
            <Row label="Mechanism" value={data.mechanism ?? "—"} />
            <Row label="Severity" value={<InjurySeverityBadge severity={data.severity} />} />
            <Row label="Status" value={<InjuryStatusBadge status={data.status} />} />
            <Row label="Injured on" value={data.injured_on} />
            <Row label="Expected return" value={data.expected_return_date ?? "—"} />
            <Row label="Actual return" value={data.actual_return_date ?? "—"} />
            <div className="col-span-2 md:col-span-3">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Notes</div>
              <div className="mt-1 whitespace-pre-wrap text-sm">{data.notes || "—"}</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="relative flex flex-col gap-3 border-l border-border/60 pl-5">
              <TimelineDot title="Injury recorded" date={data.injured_on} />
              {data.expected_return_date && (
                <TimelineDot title="Expected return" date={data.expected_return_date} />
              )}
              {data.actual_return_date && (
                <TimelineDot title="Returned to play" date={data.actual_return_date} highlight />
              )}
              <TimelineDot
                title="Last updated"
                date={format(new Date(data.updated_at), "PPP p")}
                muted
              />
            </ol>
          </CardContent>
        </Card>
      </div>

      <Dialog open={resolveOpen} onOpenChange={setResolveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Return to play</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Actual return date</Label>
              <Input
                type="date"
                min={data.injured_on}
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Notes (optional)</Label>
              <Textarea
                rows={3}
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Marking a return will resolve the injury and generate a system-sourced availability
              entry.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => resolve.mutate()} disabled={resolve.isPending}>
              {resolve.isPending ? "Saving…" : "Confirm return"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border/40 py-1.5 last:border-0">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="text-sm">{value}</span>
    </div>
  );
}

function TimelineDot({
  title,
  date,
  highlight,
  muted,
}: {
  title: string;
  date: string;
  highlight?: boolean;
  muted?: boolean;
}) {
  return (
    <li className="relative">
      <span
        className={
          "absolute -left-[26px] top-1.5 h-3 w-3 rounded-full border-2 border-background " +
          (highlight ? "bg-emerald-500" : muted ? "bg-muted-foreground/40" : "bg-primary")
        }
      />
      <div className="text-sm font-medium">{title}</div>
      <div className="text-xs text-muted-foreground">{date}</div>
    </li>
  );
}
