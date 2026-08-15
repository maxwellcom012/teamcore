import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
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
import { MatchesTabs } from "@/components/matches/matches-tabs";
import { listDeletedMatches, restoreMatch } from "@/lib/matches.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/matches/trash")({
  component: MatchesTrash,
  head: () => ({
    meta: [
      { title: "Archived matches — SHABANA FC" },
      { name: "description", content: "Restore archived or deleted matches back into the matches list." },
    ],
  }),
});

const trashKey = ["matches", "trash"] as const;

function MatchesTrash() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("match_analysis.manage");
  const qc = useQueryClient();

  const { data = [], isLoading } = useQuery({
    queryKey: trashKey,
    queryFn: () => listDeletedMatches({ data: {} }),
    enabled: canManage,
  });

  const restoreMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await restoreMatch({ data: { id } });
      return ids.length;
    },
    onSuccess: (count) => {
      toast.success(count === 1 ? "Match restored" : `${count} matches restored`);
      qc.invalidateQueries({ queryKey: trashKey });
      qc.invalidateQueries({ queryKey: qk.matches.list({}) });
    },
    onError: (err: Error) => toast.error(err.message ?? "Failed to restore"),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title="Archive"
        description="Every deleted or archived match lives here — restore any of them back into the matches list."
        actions={
          canManage && data.length > 0 ? (
            <Button
              size="sm"
              disabled={restoreMutation.isPending}
              onClick={() => restoreMutation.mutate(data.map((m) => m.id))}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" />
              Restore all
            </Button>
          ) : null
        }
      />
      <MatchesTabs />
      {!canManage ? (
        <div className="rounded-md border p-6 text-sm text-muted-foreground">
          You don't have permission to view archived matches.
        </div>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Opponent</TableHead>
                <TableHead>Competition</TableHead>
                <TableHead>Kickoff</TableHead>
                <TableHead>Archived</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={5}>Loading…</TableCell>
                </TableRow>
              )}
              {!isLoading && data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No archived matches — nothing to restore.
                  </TableCell>
                </TableRow>
              )}
              {data.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">vs {m.opponent_name}</TableCell>
                  <TableCell>{m.competition_name ?? m.competition_type}</TableCell>
                  <TableCell>{new Date(m.kickoff_at).toLocaleString()}</TableCell>
                  <TableCell>{new Date(m.deleted_at).toLocaleString()}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={restoreMutation.isPending}
                      onClick={() => restoreMutation.mutate([m.id])}
                    >
                      <RotateCcw className="mr-1 h-4 w-4" />
                      Restore
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
