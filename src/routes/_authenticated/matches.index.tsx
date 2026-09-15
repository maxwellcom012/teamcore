import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { MatchStatusBadge } from "@/components/matches/match-status-badge";
import { MatchesTabs } from "@/components/matches/matches-tabs";
import { deleteMatch, listMatches } from "@/lib/matches.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/matches/")({
  component: MatchesIndex,
  head: () => ({
    meta: [
      { title: "Matches — SHABANA FC" },
      { name: "description", content: "Match analysis workspace for tagging and review." },
      { property: "og:title", content: "Matches — SHABANA FC" },
      { property: "og:description", content: "Match analysis workspace for tagging and review." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function MatchesIndex() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("match_analysis.manage");
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<{ id: string; label: string } | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: qk.matches.list({}),
    queryFn: () => listMatches({ data: {} }),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => deleteMatch({ data: { id } }),
    onSuccess: () => {
      toast.success("Match deleted");
      queryClient.invalidateQueries({ queryKey: qk.matches.list({}) });
      setPending(null);
    },
    onError: (err: Error) => {
      toast.error(err.message ?? "Failed to delete match");
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title="Matches"
        description="Create, tag and review matches."
        actions={
          canManage ? (
            <Button asChild size="sm">
              <Link to="/matches/new">
                <Plus className="mr-1 h-4 w-4" /> New match
              </Link>
            </Button>
          ) : null
        }
      />
      <MatchesTabs />
      <div className="grid gap-3 sm:hidden">
        {isLoading && <p className="rounded-md border p-4 text-sm text-muted-foreground">Loading…</p>}
        {!isLoading && data.length === 0 && <p className="rounded-md border p-4 text-center text-sm text-muted-foreground">No matches yet.</p>}
        {data.map((m) => (
          <article key={m.id} className="rounded-lg border bg-card p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold">vs {m.opponent_name}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {m.competition_name ?? m.competition_type} · <span className="capitalize">{m.venue_type}</span>
                </p>
                <p className="mt-1 text-sm">{new Date(m.kickoff_at).toLocaleString()}</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <MatchStatusBadge status={m.status} />
                {m.score_own != null && m.score_opponent != null && (
                  <span className="rounded-md border bg-muted px-2 py-0.5 text-sm font-semibold tabular-nums">
                    {m.score_own} – {m.score_opponent}
                  </span>
                )}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-end gap-2 border-t pt-2">
              <Button asChild size="sm" variant="outline">
                <Link to="/matches/$id" params={{ id: m.id }}>Open</Link>
              </Button>
              {canManage && (
                <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setPending({ id: m.id, label: `vs ${m.opponent_name}` })} aria-label={`Delete match vs ${m.opponent_name}`}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
      <div className="hidden rounded-md border sm:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Opponent</TableHead>
              <TableHead>Competition</TableHead>
              <TableHead>Kickoff</TableHead>
              <TableHead>Venue</TableHead>
              <TableHead>Result</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={7}>Loading…</TableCell>
              </TableRow>
            )}
            {!isLoading && data.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  No matches yet.
                </TableCell>
              </TableRow>
            )}
            {data.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="font-medium">vs {m.opponent_name}</TableCell>
                <TableCell>{m.competition_name ?? m.competition_type}</TableCell>
                <TableCell>{new Date(m.kickoff_at).toLocaleString()}</TableCell>
                <TableCell className="capitalize">{m.venue_type}</TableCell>
                <TableCell>
                  {m.score_own != null && m.score_opponent != null ? (
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                        m.score_own > m.score_opponent
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600"
                          : m.score_own < m.score_opponent
                            ? "border-red-500/30 bg-red-500/10 text-red-600"
                            : "border-border bg-muted text-muted-foreground"
                      }`}
                    >
                      {m.score_own} – {m.score_opponent}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <MatchStatusBadge status={m.status} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link to="/matches/$id" params={{ id: m.id }}>
                        Open
                      </Link>
                    </Button>
                    {canManage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() =>
                          setPending({ id: m.id, label: `vs ${m.opponent_name}` })
                        }
                        aria-label={`Delete match vs ${m.opponent_name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete match?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the match {pending?.label ?? ""} along with its events,
              squad, and participations. This action cannot be undone from the UI.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={removeMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pending) removeMutation.mutate(pending.id);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {removeMutation.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
