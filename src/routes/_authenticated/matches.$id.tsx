import { createFileRoute, Link, Outlet, useMatches } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MatchStatusBadge } from "@/components/matches/match-status-badge";
import { MatchNotFound } from "@/components/matches/match-not-found";
import { getMatch, setMatchStatus, updateMatchDraft } from "@/lib/matches.functions";
import { listVideoSources } from "@/lib/match-video.functions";
import { listEvents, getMatchSquad } from "@/lib/matches.functions";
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
  const inParticipationView = matches.some((m) => m.routeId.endsWith("matches/$id/participation"));
  const inVideoView = matches.some((m) => m.routeId.endsWith("matches/$id/video"));
  const inVizView = matches.some((m) => m.routeId.endsWith("matches/$id/visualization"));
  const inSequencesView = matches.some((m) => m.routeId.endsWith("matches/$id/sequences"));
  const inAnalysisView = matches.some((m) => m.routeId.endsWith("matches/$id/analysis"));
  const inTimeBreakdownView = matches.some((m) => m.routeId.endsWith("matches/$id/time-breakdown"));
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
        abandoned: boolean | null;
        round_label: string | null;
        competition_name: string | null;
      }
    | undefined;

  const videoQ = useQuery({
    queryKey: qk.matches.videoSources(id),
    queryFn: () => listVideoSources({ data: { matchId: id } }),
  });
  const squadQ = useQuery({
    queryKey: qk.matches.squad(id),
    queryFn: () => getMatchSquad({ data: { matchId: id } }),
  });
  const eventsQ = useQuery({
    queryKey: qk.matches.events(id),
    queryFn: () => listEvents({ data: { matchId: id } }),
  });

  const abandonM = useMutation({
    mutationFn: (abandoned: boolean) => updateMatchDraft({ data: { id, abandoned } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.detail(id) });
      toast.success("Match state updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const readiness = [
    { label: "Info", ready: Boolean(match?.opponent_name), to: "/matches/$id/edit" as const },
    { label: "Video", ready: (videoQ.data ?? []).length > 0, to: "/matches/$id/video" as const },
    { label: "Squad", ready: (squadQ.data ?? []).length > 0, to: "/matches/$id/squad" as const },
    { label: "Tagged", ready: (eventsQ.data ?? []).length > 0, to: "/matches/$id/tag" as const },
  ];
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

  if (matchQ.isSuccess && !matchQ.data) return <MatchNotFound />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title={match ? `vs ${match.opponent_name}` : "Match"}
        description={match ? undefined : "Loading…"}
        actions={
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {hasScore ? (
              <Badge
                variant="secondary"
                className="shrink-0 whitespace-nowrap px-2.5 py-1 text-sm font-semibold tabular-nums"
                title="Score — syncs automatically from tagged goals"
              >
                {match.score_own} – {match.score_opponent}
              </Badge>
            ) : (
              <Badge variant="outline" title="The score fills in as goals are tagged">
                Score syncs from tagging
              </Badge>
            )}
            {match?.abandoned && <Badge variant="destructive">Abandoned</Badge>}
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
            {canManage && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => abandonM.mutate(!match?.abandoned)}
              >
                {match?.abandoned ? "Mark as played" : "Mark abandoned"}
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
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
        <span className="text-muted-foreground">Ready:</span>
        {readiness.map((r) => (
          <Link
            key={r.label}
            to={r.to}
            params={{ id }}
            className={
              r.ready
                ? "rounded-full bg-primary/10 px-2.5 py-1 font-medium text-foreground"
                : "rounded-full border border-dashed px-2.5 py-1 text-muted-foreground"
            }
          >
            {r.ready ? "✓ " : ""}
            {r.label}
          </Link>
        ))}
      </div>

      <div className="-mx-1 flex max-w-full flex-nowrap gap-2 overflow-x-auto px-1 pb-1">
        <Button className="shrink-0" asChild variant={inVideoView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/video" params={{ id }}>
            Video
          </Link>
        </Button>
        <Button className="shrink-0" asChild variant={inSquadView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/squad" params={{ id }}>
            Squad
          </Link>
        </Button>
        <Button className="shrink-0" asChild variant={inParticipationView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/participation" params={{ id }}>
            Participation
          </Link>
        </Button>
        {canTag && (
          <Button className="shrink-0" asChild variant="outline" size="sm">
            <Link to="/matches/$id/tag" params={{ id }}>
              Open tagging workspace
            </Link>
          </Button>
        )}
        <Button className="shrink-0" asChild variant={inVizView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/visualization" params={{ id }}>
            Visualization
          </Link>
        </Button>
        <Button className="shrink-0" asChild variant={inSequencesView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/sequences" params={{ id }}>
            Sequences
          </Link>
        </Button>
        <Button className="shrink-0" asChild variant={inAnalysisView ? "default" : "outline"} size="sm">
          <Link to="/matches/$id/analysis" params={{ id }}>
            Analysis
          </Link>
        </Button>
        {timeBreakdownOn && (
          <Button className="shrink-0" asChild variant={inTimeBreakdownView ? "default" : "outline"} size="sm">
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
