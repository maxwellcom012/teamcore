import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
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
import { MatchStatusBadge } from "@/components/matches/match-status-badge";
import { MatchesTabs } from "@/components/matches/matches-tabs";
import { listMatches } from "@/lib/matches.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/matches/")({
  component: MatchesIndex,
  head: () => ({
    meta: [
      { title: "Matches — SHABANA FC" },
      { name: "description", content: "Match analysis workspace for tagging and review." },
    ],
  }),
});

function MatchesIndex() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("match_analysis.manage");
  const { data = [], isLoading } = useQuery({
    queryKey: qk.matches.list({}),
    queryFn: () => listMatches({ data: {} }),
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
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Opponent</TableHead>
              <TableHead>Competition</TableHead>
              <TableHead>Kickoff</TableHead>
              <TableHead>Venue</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={6}>Loading…</TableCell>
              </TableRow>
            )}
            {!isLoading && data.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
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
                  <MatchStatusBadge status={m.status} />
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link to="/matches/$id" params={{ id: m.id }}>
                      Open
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
