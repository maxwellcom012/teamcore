import { createFileRoute, Link, Outlet, useMatches } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MatchStatusBadge } from "@/components/matches/match-status-badge";
import { getMatch, setMatchStatus } from "@/lib/matches.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/matches/$id")({
  component: MatchLayout,
});

function MatchLayout() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("match_analysis.manage");
  const canTag = hasPermission("match_analysis.tag") || canManage;
  const matches = useMatches();
  const inTagView = matches.some((m) => m.routeId.endsWith("matches/$id/tag"));
  const inSquadView = matches.some((m) => m.routeId.endsWith("matches/$id/squad"));
  const inParticipationView = matches.some((m) =>
    m.routeId.endsWith("matches/$id/participation"),
  );
  const inVizView = matches.some((m) => m.routeId.endsWith("matches/$id/visualization"));
  const inAnalysisView = matches.some((m) => m.routeId.endsWith("matches/$id/analysis"));
  const inTimeBreakdownView = matches.some((m) =>
    m.routeId.endsWith("matches/$id/time-breakdown"),
  );
  const inLiveAnalysisView = matches.some((m) =>
    m.routeId.endsWith("matches/$id/live-analysis"),
  );
  const { activeModules } = usePermissions();
  const timeBreakdownOn = activeModules.includes("time_breakdown");

  const matchQ = useQuery({
    queryKey: qk.matches.detail(id),
    queryFn: () => getMatch({ data: { id } }),
  });
  const match = matchQ.data as
    | {
        opponent_name: string;
        status: string;
        score_own: number | null;
        score_opponent: number | null;
      }
    | undefined;
  const hasScore = match != null && match.score_own != null && match.score_opponent != null;

  const statusM = useMutation({
    mutationFn: (s: "scheduled" | "live" | "completed") =>
      setMatchStatus({ data: { id, status: s } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.detail(id) });
      toast.success("Status updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (inTagView) return <Outlet />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title={match ? `vs ${match.opponent_name}` : "Match"}
        description={match ? undefined : "Loading…"}
        actions={
          <div className="flex items-center gap-2">
            {hasScore && (
              <Badge
                variant="secondary"
                className="px-2.5 py-1 text-sm font-semibold tabular-nums"
                title="Final score (us – opponent)"
              >
                {match.score_own} – {match.score_opponent}
              </Badge>
            )}
            {match && <MatchStatusBadge status={match.status} />}
            {canManage && (
              <Button asChild size="sm" variant="outline">
                <Link to="/matches/$id/edit" params={{ id }}>
                  Edit
                </Link>
              </Button>
            )}
            {canManage && match?.status === "scheduled" && (
              <Button size="sm" variant="outline" onClick={() => statusM.mutate("live")}>
                Start tagging
              </Button>
            )}
            {canManage && match?.status === "live" && (
              <Button size="sm" onClick={() => statusM.mutate("completed")}>
                Submit
              </Button>
            )}
            {canManage && match?.status === "completed" && (
              <Button size="sm" variant="outline" onClick={() => statusM.mutate("live")}>
                Reopen
              </Button>
            )}
          </div>
        }
      />
      <div className="flex flex-wrap gap-2">
        <Button asChild variant={inSquadView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/squad" params={{ id }}>
            Squad
          </Link>
        </Button>
        <Button asChild variant={inParticipationView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/participation" params={{ id }}>
            Participation
          </Link>
        </Button>
        {canTag && (
          <Button asChild variant="outline" size="sm">
            <Link to="/matches/$id/tag" params={{ id }}>
              Open tagging workspace
            </Link>
          </Button>
        )}
        {canTag && (
          <Button
            asChild
            variant={inLiveAnalysisView ? "default" : "outline"}
            size="sm"
          >
            <Link to="/matches/$id/live-analysis" params={{ id }}>
              Live Game Analysis
            </Link>
          </Button>
        )}
        <Button asChild variant={inVizView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/visualization" params={{ id }}>
            Visualization
          </Link>
        </Button>
        <Button asChild variant={inAnalysisView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/analysis" params={{ id }}>
            Analysis
          </Link>
        </Button>
        {timeBreakdownOn && (
          <Button asChild variant={inTimeBreakdownView ? "default" : "outline"} size="sm">
            <Link to="/matches/$id/time-breakdown" params={{ id }}>
              Time Breakdown
            </Link>
          </Button>
        )}
      </div>
      <Outlet />
    </div>
  );
}
